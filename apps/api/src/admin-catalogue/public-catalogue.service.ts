import { Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  eq,
  ilike,
  inArray,
  or,
  type SQL,
} from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import {
  brands,
  categories,
  productImages,
  productVariants,
  products,
} from '../db/schema.js';

@Injectable()
export class PublicCatalogueService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getCatalogue(search?: string, categorySlug?: string) {
    const db = this.databaseService.db;

    const categoryRows = await db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        description: categories.description,
        imageUrl: categories.imageUrl,
      })
      .from(categories)
      .where(eq(categories.status, 'active'))
      .orderBy(asc(categories.sortOrder), asc(categories.name));

    const conditions: SQL[] = [
      eq(products.status, 'active'),
      eq(categories.status, 'active'),
    ];

    if (categorySlug?.trim()) {
      conditions.push(eq(categories.slug, categorySlug.trim()));
    }

    if (search?.trim()) {
      const pattern = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(products.name, pattern),
          ilike(products.shortDescription, pattern),
          ilike(products.description, pattern),
        )!,
      );
    }

    const rows = await db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        shortDescription: products.shortDescription,
        description: products.description,
        category: {
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
        },
        brand: {
          name: brands.name,
          logoUrl: brands.logoUrl,
        },
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(and(...conditions))
      .orderBy(asc(products.name));

    const productIds = rows.map((row) => row.id);

    const [imageRows, variantRows] = productIds.length
      ? await Promise.all([
          db
            .select({
              productId: productImages.productId,
              imageUrl: productImages.imageUrl,
              altText: productImages.altText,
              sortOrder: productImages.sortOrder,
            })
            .from(productImages)
            .where(
              and(
                inArray(productImages.productId, productIds),
                eq(productImages.commercialUseStatus, 'approved'),
              ),
            )
            .orderBy(asc(productImages.sortOrder)),
          db
            .select({
              productId: productVariants.productId,
              id: productVariants.id,
              name: productVariants.name,
              attributes: productVariants.attributes,
            })
            .from(productVariants)
            .where(
              and(
                inArray(productVariants.productId, productIds),
                eq(productVariants.status, 'active'),
              ),
            )
            .orderBy(asc(productVariants.sortOrder)),
        ])
      : [[], []];

    const imagesByProduct = new Map<string, typeof imageRows>();
    for (const image of imageRows) {
      const current = imagesByProduct.get(image.productId) ?? [];
      current.push(image);
      imagesByProduct.set(image.productId, current);
    }

    const variantsByProduct = new Map<string, typeof variantRows>();
    for (const variant of variantRows) {
      const current = variantsByProduct.get(variant.productId) ?? [];
      current.push(variant);
      variantsByProduct.set(variant.productId, current);
    }

    return {
      categories: categoryRows,
      products: rows.map((product) => ({
        ...product,
        images: (imagesByProduct.get(product.id) ?? []).map((image) => ({
          imageUrl: image.imageUrl,
          altText: image.altText,
        })),
        variants: (variantsByProduct.get(product.id) ?? []).map(
          (variant) => ({
            id: variant.id,
            name: variant.name,
            attributes: variant.attributes,
          }),
        ),
      })),
    };
  }

  async getProductBySlug(slug: string) {
    const db = this.databaseService.db;

    const rows = await db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        shortDescription: products.shortDescription,
        description: products.description,
        category: {
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
        },
        brand: {
          name: brands.name,
          logoUrl: brands.logoUrl,
        },
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(
        and(
          eq(products.slug, slug),
          eq(products.status, 'active'),
          eq(categories.status, 'active'),
        ),
      )
      .limit(1);

    const product = rows[0];

    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    const [imageRows, variantRows] = await Promise.all([
      db
        .select({
          imageUrl: productImages.imageUrl,
          altText: productImages.altText,
          sortOrder: productImages.sortOrder,
        })
        .from(productImages)
        .where(
          and(
            eq(productImages.productId, product.id),
            eq(productImages.commercialUseStatus, 'approved'),
          ),
        )
        .orderBy(asc(productImages.sortOrder)),
      db
        .select({
          id: productVariants.id,
          name: productVariants.name,
          attributes: productVariants.attributes,
        })
        .from(productVariants)
        .where(
          and(
            eq(productVariants.productId, product.id),
            eq(productVariants.status, 'active'),
          ),
        )
        .orderBy(asc(productVariants.sortOrder)),
    ]);

    return {
      ...product,
      images: imageRows.map((image) => ({
        imageUrl: image.imageUrl,
        altText: image.altText,
      })),
      variants: variantRows.map((variant) => ({
        id: variant.id,
        name: variant.name,
        attributes: variant.attributes,
      })),
    };
  }
}
