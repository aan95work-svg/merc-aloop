import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, gt, ne } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import {
  countries,
  productImages,
  productVariants,
  products,
  profiles,
  resellerApplications,
  resellerEntitlementLots,
  shopProductPrices,
  shops,
} from '../db/schema.js';

export interface UpdateMyShopInput {
  name?: string;
  slug?: string;
  description?: string;
  logoUrl?: string;
}

export interface SaveShopProductInput {
  productVariantId: string;
  countryId: string;
  sellingPriceUsdt: string | number;
}

@Injectable()
export class ShopsService {
  constructor(private readonly database: DatabaseService) {}

  private async assertApprovedReseller(userId: string) {
    const [profile] = await this.database.db
      .select({
        id: profiles.id,
        uid: profiles.uid,
        displayName: profiles.displayName,
        status: profiles.status,
      })
      .from(profiles)
      .where(eq(profiles.id, userId))
      .limit(1);

    if (!profile) {
      throw new NotFoundException('User profile was not found.');
    }

    if (profile.status !== 'active') {
      throw new ForbiddenException(
        'Your account is not active. Shop access is unavailable.',
      );
    }

    const [application] = await this.database.db
      .select({
        businessName: resellerApplications.businessName,
      })
      .from(resellerApplications)
      .where(
        and(
          eq(resellerApplications.userId, userId),
          eq(resellerApplications.status, 'approved'),
        ),
      )
      .orderBy(desc(resellerApplications.reviewedAt))
      .limit(1);

    if (!application) {
      throw new ForbiddenException(
        'Only approved resellers can access My Shop.',
      );
    }

    return {
      profile,
      businessName: application.businessName,
    };
  }

  async getOrCreateMyShop(userId: string) {
    const reseller = await this.assertApprovedReseller(userId);

    const [existingShop] = await this.database.db
      .select()
      .from(shops)
      .where(eq(shops.ownerUserId, userId))
      .limit(1);

    if (existingShop) {
      return existingShop;
    }

    const baseName =
      reseller.businessName?.trim() ||
      reseller.profile.displayName?.trim() ||
      'My MercaLoop Shop';

    const baseSlug = baseName
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'merc aloop-shop';

    const slug = `${baseSlug}-${reseller.profile.uid.toLowerCase()}`;

    await this.database.db
      .insert(shops)
      .values({
        ownerUserId: userId,
        name: baseName.slice(0, 80),
        slug,
        status: 'active',
        storefrontConfig: {
          description: '',
          logoUrl: '',
          theme: 'dark',
        },
      })
      .onConflictDoNothing();

    const [createdShop] = await this.database.db
      .select()
      .from(shops)
      .where(eq(shops.ownerUserId, userId))
      .limit(1);

    if (!createdShop) {
      throw new ConflictException(
        'Unable to create your shop. Please try again.',
      );
    }

    return createdShop;
  }

  async getMyShopProducts(userId: string) {
    const shop = await this.getOrCreateMyShop(userId);

    const stockRows = await this.database.db
      .select({
        productVariantId: resellerEntitlementLots.productVariantId,
        countryId: resellerEntitlementLots.countryId,
        availableQuantity: resellerEntitlementLots.availableQuantity,
        productName: products.name,
        productDescription: products.shortDescription,
        productId: products.id,
        variantName: productVariants.name,
        sku: productVariants.sku,
        countryName: countries.name,
        countryCode: countries.iso2Code,
      })
      .from(resellerEntitlementLots)
      .innerJoin(
        productVariants,
        eq(productVariants.id, resellerEntitlementLots.productVariantId),
      )
      .innerJoin(products, eq(products.id, productVariants.productId))
      .innerJoin(
        countries,
        eq(countries.id, resellerEntitlementLots.countryId),
      )
      .where(
        and(
          eq(resellerEntitlementLots.resellerUserId, userId),
          gt(resellerEntitlementLots.availableQuantity, 0),
          eq(products.status, 'active'),
          eq(productVariants.status, 'active'),
        ),
      );

    const stockMap = new Map<string, {
      productVariantId: string;
      countryId: string;
      productId: string;
      productName: string;
      productDescription: string | null;
      variantName: string;
      sku: string;
      countryName: string;
      countryCode: string;
      availableQuantity: number;
    }>();

    for (const row of stockRows) {
      const key = `${row.productVariantId}:${row.countryId}`;
      const existing = stockMap.get(key);

      if (existing) {
        existing.availableQuantity += row.availableQuantity;
      } else {
        stockMap.set(key, {
          productVariantId: row.productVariantId,
          countryId: row.countryId,
          productId: row.productId,
          productName: row.productName,
          productDescription: row.productDescription,
          variantName: row.variantName,
          sku: row.sku,
          countryName: row.countryName,
          countryCode: row.countryCode,
          availableQuantity: row.availableQuantity,
        });
      }
    }

    const [priceRows, imageRows] = await Promise.all([
      this.database.db
        .select({
          productVariantId: shopProductPrices.productVariantId,
          countryId: shopProductPrices.countryId,
          sellingPriceUsdt: shopProductPrices.sellingPriceUsdt,
        })
        .from(shopProductPrices)
        .where(eq(shopProductPrices.shopId, shop.id)),

      stockMap.size
        ? this.database.db
            .select({
              productId: productImages.productId,
              imageUrl: productImages.imageUrl,
              altText: productImages.altText,
              sortOrder: productImages.sortOrder,
            })
            .from(productImages)
            .where(
              and(
                eq(productImages.commercialUseStatus, 'approved'),
              ),
            )
            .orderBy(asc(productImages.sortOrder))
        : Promise.resolve([]),
    ]);

    const priceMap = new Map(
      priceRows.map((row) => [
        `${row.productVariantId}:${row.countryId}`,
        row.sellingPriceUsdt,
      ]),
    );

    const imageMap = new Map<string, string>();

    for (const image of imageRows) {
      if (!imageMap.has(image.productId)) {
        imageMap.set(image.productId, image.imageUrl);
      }
    }

    return Array.from(stockMap.values()).map((item) => {
      const key = `${item.productVariantId}:${item.countryId}`;
      const sellingPrice = priceMap.get(key);

      return {
        ...item,
        imageUrl: imageMap.get(item.productId) ?? null,
        selected: sellingPrice !== undefined,
        sellingPriceUsdt: sellingPrice ?? null,
      };
    });
  }

  async saveMyShopProduct(
    userId: string,
    input: SaveShopProductInput,
  ) {
    const shop = await this.getOrCreateMyShop(userId);

    if (
      typeof input.productVariantId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.productVariantId)
    ) {
      throw new BadRequestException('Invalid product variant.');
    }

    if (
      typeof input.countryId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.countryId)
    ) {
      throw new BadRequestException('Invalid destination country.');
    }

    const priceText = String(input.sellingPriceUsdt ?? '').trim();

    if (!/^\d{1,12}(?:\.\d{1,8})?$/.test(priceText)) {
      throw new BadRequestException(
        'Selling price must be a positive USDT amount with up to 8 decimal places.',
      );
    }

    if (!Number.isFinite(Number(priceText)) || Number(priceText) <= 0) {
      throw new BadRequestException('Selling price must be greater than zero.');
    }

    const [entitlement] = await this.database.db
      .select({
        id: resellerEntitlementLots.id,
      })
      .from(resellerEntitlementLots)
      .innerJoin(
        productVariants,
        eq(productVariants.id, resellerEntitlementLots.productVariantId),
      )
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(
        and(
          eq(resellerEntitlementLots.resellerUserId, userId),
          eq(resellerEntitlementLots.productVariantId, input.productVariantId),
          eq(resellerEntitlementLots.countryId, input.countryId),
          gt(resellerEntitlementLots.availableQuantity, 0),
          eq(productVariants.status, 'active'),
          eq(products.status, 'active'),
        ),
      )
      .limit(1);

    if (!entitlement) {
      throw new ForbiddenException(
        'You cannot list this product because you have no available entitlement for this variant and country.',
      );
    }

    await this.database.db
      .insert(shopProductPrices)
      .values({
        shopId: shop.id,
        productVariantId: input.productVariantId,
        countryId: input.countryId,
        sellingPriceUsdt: priceText,
        createdBy: userId,
      })
      .onConflictDoUpdate({
        target: [
          shopProductPrices.shopId,
          shopProductPrices.productVariantId,
          shopProductPrices.countryId,
        ],
        set: {
          sellingPriceUsdt: priceText,
          updatedAt: new Date(),
        },
      });

    return {
      success: true,
      message: 'Product selling price saved.',
    };
  }

  async getPublicProductOffers(productSlug: string) {
    const normalizedSlug = String(productSlug ?? '').trim().toLowerCase();

    if (
      normalizedSlug.length < 2 ||
      normalizedSlug.length > 120 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug)
    ) {
      throw new NotFoundException('Product not found.');
    }

    const [product] = await this.database.db
      .select({ id: products.id })
      .from(products)
      .where(
        and(
          eq(products.slug, normalizedSlug),
          eq(products.status, 'active'),
        ),
      )
      .limit(1);

    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    const rows = await this.database.db
      .select({
        shopId: shops.id,
        shopName: shops.name,
        shopSlug: shops.slug,
        productVariantId: shopProductPrices.productVariantId,
        countryId: shopProductPrices.countryId,
        sellingPriceUsdt: shopProductPrices.sellingPriceUsdt,
        variantName: productVariants.name,
        sku: productVariants.sku,
        countryName: countries.name,
        countryCode: countries.iso2Code,
        availableQuantity: resellerEntitlementLots.availableQuantity,
      })
      .from(shopProductPrices)
      .innerJoin(shops, eq(shops.id, shopProductPrices.shopId))
      .innerJoin(
        productVariants,
        eq(productVariants.id, shopProductPrices.productVariantId),
      )
      .innerJoin(
        countries,
        eq(countries.id, shopProductPrices.countryId),
      )
      .innerJoin(
        resellerEntitlementLots,
        and(
          eq(resellerEntitlementLots.resellerUserId, shops.ownerUserId),
          eq(
            resellerEntitlementLots.productVariantId,
            shopProductPrices.productVariantId,
          ),
          eq(resellerEntitlementLots.countryId, shopProductPrices.countryId),
        ),
      )
      .where(
        and(
          eq(productVariants.productId, product.id),
          eq(shops.status, 'active'),
          eq(productVariants.status, 'active'),
          gt(resellerEntitlementLots.availableQuantity, 0),
        ),
      );

    const offerMap = new Map<string, {
      shopId: string;
      shopName: string;
      shopSlug: string;
      productVariantId: string;
      variantName: string;
      sku: string;
      countryId: string;
      countryName: string;
      countryCode: string;
      sellingPriceUsdt: string;
      availableQuantity: number;
    }>();

    for (const row of rows) {
      const key = [
        row.shopId,
        row.productVariantId,
        row.countryId,
      ].join(':');

      const existing = offerMap.get(key);

      if (existing) {
        existing.availableQuantity += row.availableQuantity;
      } else {
        offerMap.set(key, {
          shopId: row.shopId,
          shopName: row.shopName,
          shopSlug: row.shopSlug,
          productVariantId: row.productVariantId,
          variantName: row.variantName,
          sku: row.sku,
          countryId: row.countryId,
          countryName: row.countryName,
          countryCode: row.countryCode,
          sellingPriceUsdt: row.sellingPriceUsdt,
          availableQuantity: row.availableQuantity,
        });
      }
    }

    return {
      productId: product.id,
      offers: Array.from(offerMap.values()).sort((a, b) =>
        Number(a.sellingPriceUsdt) - Number(b.sellingPriceUsdt),
      ),
    };
  }
  async getPublicShopBySlug(slug: string) {
    const normalizedSlug = String(slug ?? '').trim().toLowerCase();

    if (
      normalizedSlug.length < 3 ||
      normalizedSlug.length > 60 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug)
    ) {
      throw new NotFoundException('Shop not found.');
    }

    const [shop] = await this.database.db
      .select({
        id: shops.id,
        ownerUserId: shops.ownerUserId,
        name: shops.name,
        slug: shops.slug,
        storefrontConfig: shops.storefrontConfig,
      })
      .from(shops)
      .where(
        and(
          eq(shops.slug, normalizedSlug),
          eq(shops.status, 'active'),
        ),
      )
      .limit(1);

    if (!shop) {
      throw new NotFoundException('Shop not found.');
    }

    const config = (shop.storefrontConfig ?? {}) as Record<string, unknown>;

    const rows = await this.database.db
      .select({
        productVariantId: shopProductPrices.productVariantId,
        countryId: shopProductPrices.countryId,
        sellingPriceUsdt: shopProductPrices.sellingPriceUsdt,
        productId: products.id,
        productName: products.name,
        productDescription: products.shortDescription,
        variantName: productVariants.name,
        sku: productVariants.sku,
        countryName: countries.name,
        countryCode: countries.iso2Code,
        availableQuantity: resellerEntitlementLots.availableQuantity,
      })
      .from(shopProductPrices)
      .innerJoin(
        productVariants,
        eq(productVariants.id, shopProductPrices.productVariantId),
      )
      .innerJoin(products, eq(products.id, productVariants.productId))
      .innerJoin(
        countries,
        eq(countries.id, shopProductPrices.countryId),
      )
      .innerJoin(
        resellerEntitlementLots,
        and(
          eq(resellerEntitlementLots.resellerUserId, shop.ownerUserId),
          eq(
            resellerEntitlementLots.productVariantId,
            shopProductPrices.productVariantId,
          ),
          eq(resellerEntitlementLots.countryId, shopProductPrices.countryId),
        ),
      )
      .where(
        and(
          eq(shopProductPrices.shopId, shop.id),
          gt(resellerEntitlementLots.availableQuantity, 0),
          eq(products.status, 'active'),
          eq(productVariants.status, 'active'),
        ),
      );

    const productMap = new Map<string, {
      productVariantId: string;
      countryId: string;
      productId: string;
      name: string;
      description: string | null;
      variantName: string;
      sku: string;
      countryName: string;
      countryCode: string;
      sellingPriceUsdt: string;
      availableQuantity: number;
    }>();

    for (const row of rows) {
      const key = `${row.productVariantId}:${row.countryId}`;
      const existing = productMap.get(key);

      if (existing) {
        existing.availableQuantity += row.availableQuantity;
      } else {
        productMap.set(key, {
          productVariantId: row.productVariantId,
          countryId: row.countryId,
          productId: row.productId,
          name: row.productName,
          description: row.productDescription,
          variantName: row.variantName,
          sku: row.sku,
          countryName: row.countryName,
          countryCode: row.countryCode,
          sellingPriceUsdt: row.sellingPriceUsdt,
          availableQuantity: row.availableQuantity,
        });
      }
    }

    const productIds = [...new Set(
      Array.from(productMap.values()).map((item) => item.productId),
    )];

    const images = productIds.length
      ? await this.database.db
          .select({
            productId: productImages.productId,
            imageUrl: productImages.imageUrl,
            altText: productImages.altText,
            sortOrder: productImages.sortOrder,
          })
          .from(productImages)
          .where(
            and(
              eq(productImages.commercialUseStatus, 'approved'),
            ),
          )
          .orderBy(asc(productImages.sortOrder))
      : [];

    const imageMap = new Map<string, string>();

    for (const image of images) {
      if (productIds.includes(image.productId) && !imageMap.has(image.productId)) {
        imageMap.set(image.productId, image.imageUrl);
      }
    }

    return {
      id: shop.id,
      name: shop.name,
      slug: shop.slug,
      description:
        typeof config.description === 'string'
          ? config.description
          : '',
      logoUrl:
        typeof config.logoUrl === 'string'
          ? config.logoUrl
          : '',
      products: Array.from(productMap.values()).map((item) => ({
        productVariantId: item.productVariantId,
        name: item.name,
        description: item.description,
        variantName: item.variantName,
        sku: item.sku,
        countryId: item.countryId,
        countryName: item.countryName,
        countryCode: item.countryCode,
        sellingPriceUsdt: item.sellingPriceUsdt,
        availableQuantity: item.availableQuantity,
        imageUrl: imageMap.get(item.productId) ?? null,
      })),
    };
  }

  async updateMyShop(userId: string, input: UpdateMyShopInput) {
    const shop = await this.getOrCreateMyShop(userId);

    const updates: {
      name?: string;
      slug?: string;
      storefrontConfig?: Record<string, unknown>;
      updatedAt: Date;
    } = {
      updatedAt: new Date(),
    };

    if (input.name !== undefined) {
      if (
        typeof input.name !== 'string' ||
        input.name.trim().length < 2 ||
        input.name.trim().length > 80
      ) {
        throw new BadRequestException(
          'Shop name must contain between 2 and 80 characters.',
        );
      }

      updates.name = input.name.trim();
    }

    if (input.slug !== undefined) {
      const slug = String(input.slug).trim().toLowerCase();

      if (
        slug.length < 3 ||
        slug.length > 60 ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
      ) {
        throw new BadRequestException(
          'Shop URL must contain 3 to 60 lowercase letters, numbers or hyphen-separated words.',
        );
      }

      const [slugOwner] = await this.database.db
        .select({ id: shops.id })
        .from(shops)
        .where(
          and(
            eq(shops.slug, slug),
            ne(shops.ownerUserId, userId),
          ),
        )
        .limit(1);

      if (slugOwner) {
        throw new ConflictException('This shop URL is already in use.');
      }

      updates.slug = slug;
    }

    const config = {
      ...((shop.storefrontConfig ?? {}) as Record<string, unknown>),
    };

    if (input.description !== undefined) {
      if (
        typeof input.description !== 'string' ||
        input.description.length > 1000
      ) {
        throw new BadRequestException(
          'Shop description cannot exceed 1000 characters.',
        );
      }

      config.description = input.description.trim();
    }

    if (input.logoUrl !== undefined) {
      if (
        typeof input.logoUrl !== 'string' ||
        input.logoUrl.length > 2048
      ) {
        throw new BadRequestException('Invalid shop logo URL.');
      }

      const logoUrl = input.logoUrl.trim();

      if (logoUrl !== '' && !/^https?:\/\/[^\s]+$/i.test(logoUrl)) {
        throw new BadRequestException(
          'Shop logo must use a valid HTTP or HTTPS URL.',
        );
      }

      config.logoUrl = logoUrl;
    }

    if (
      input.description !== undefined ||
      input.logoUrl !== undefined
    ) {
      updates.storefrontConfig = config;
    }

    try {
      const [updatedShop] = await this.database.db
        .update(shops)
        .set(updates)
        .where(eq(shops.id, shop.id))
        .returning();

      if (!updatedShop) {
        throw new NotFoundException('Your shop was not found.');
      }

      return updatedShop;
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException ||
        error instanceof ConflictException
      ) {
        throw error;
      }

      throw new ConflictException(
        'Unable to update your shop. Check whether the shop URL is already in use.',
      );
    }
  }
}