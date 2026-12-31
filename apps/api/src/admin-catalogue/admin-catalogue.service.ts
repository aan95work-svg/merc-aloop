
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNull,
  lte,
  or,
  type SQL,
} from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import {
  adminAuditLogs,
  brands,
  categories,
  countries,
  productImages,
  productVariantCountryPrices,
  productVariants,
  products,
  roles,
  userRoles,
} from '../db/schema.js';
import { PermissionsService } from '../permissions/permissions.service.js';

type Input = Record<string, unknown>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class AdminCatalogueService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private requiredText(value: unknown, field: string): string {
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(`${field} is required.`);
    }

    return value.trim();
  }

  private optionalText(value: unknown): string | null {
    if (value === undefined || value === null || value === '') {
      return null;
    }

    if (typeof value !== 'string') {
      throw new BadRequestException('Invalid text value.');
    }

    return value.trim() || null;
  }

  private uuid(value: unknown, field: string): string {
    if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
      throw new BadRequestException(`${field} must be a valid UUID.`);
    }

    return value;
  }

  private slug(value: unknown, fallback: string): string {
    const source =
      typeof value === 'string' && value.trim()
        ? value
        : fallback;

    const result = source
      .trim()
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    if (!result) {
      throw new BadRequestException('A valid slug is required.');
    }

    return result;
  }

  private async audit(
    tx: any,
    actorUserId: string,
    action: string,
    targetType: string,
    targetId: string,
    beforeData: unknown,
    afterData: unknown,
  ) {
    await tx.insert(adminAuditLogs).values({
      actorUserId,
      action,
      targetType,
      targetId,
      beforeData,
      afterData,
    });
  }

  private async requireCategory(
    categoryId: string,
    activeOnly = false,
  ) {
    const [category] = await this.databaseService.db
      .select()
      .from(categories)
      .where(
        activeOnly
          ? and(
              eq(categories.id, categoryId),
              eq(categories.status, 'active'),
            )
          : eq(categories.id, categoryId),
      )
      .limit(1);

    if (!category) {
      throw new NotFoundException('Category not found.');
    }

    return category;
  }

  // ---------------------------------------------------------
  // CATEGORIES
  // ---------------------------------------------------------

  async getCategories(adminUserId: string) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.view',
    );

    return this.databaseService.db
      .select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
  }

  async createCategory(adminUserId: string, input: Input) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const name = this.requiredText(input.name, 'Category name');
    const slug = this.slug(input.slug, name);

    const parentCategoryId = input.parentCategoryId
      ? this.uuid(input.parentCategoryId, 'Parent category ID')
      : null;

    if (parentCategoryId) {
      await this.requireCategory(parentCategoryId, true);
    }

    const values = {
      name,
      slug,
      parentCategoryId,
      description: this.optionalText(input.description),
      imageUrl: this.optionalText(input.imageUrl),
      sortOrder: Number.isInteger(input.sortOrder)
        ? Number(input.sortOrder)
        : 0,
      status:
        input.status === 'inactive'
          ? 'inactive' as const
          : 'active' as const,
    };

    try {
      return await this.databaseService.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(categories)
          .values(values)
          .returning();

        await this.audit(
          tx,
          adminUserId,
          'catalogue.category.created',
          'category',
          created.id,
          null,
          created,
        );

        return created;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new ConflictException('Category name or slug already exists.');
      }

      throw error;
    }
  }

  async updateCategory(
    adminUserId: string,
    categoryId: string,
    input: Input,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const id = this.uuid(categoryId, 'Category ID');
    const before = await this.requireCategory(id);

    const patch: Record<string, unknown> = {};

    if (input.name !== undefined) {
      patch.name = this.requiredText(input.name, 'Category name');
    }

    if (input.slug !== undefined) {
      patch.slug = this.slug(input.slug, before.name);
    }

    if (input.description !== undefined) {
      patch.description = this.optionalText(input.description);
    }

    if (input.imageUrl !== undefined) {
      patch.imageUrl = this.optionalText(input.imageUrl);
    }

    if (input.sortOrder !== undefined) {
      const sortOrder = Number(input.sortOrder);

      if (!Number.isInteger(sortOrder)) {
        throw new BadRequestException('sortOrder must be an integer.');
      }

      patch.sortOrder = sortOrder;
    }

    if (input.status !== undefined) {
      if (input.status !== 'active' && input.status !== 'inactive') {
        throw new BadRequestException('Invalid category status.');
      }

      patch.status = input.status;
    }

    if (input.parentCategoryId !== undefined) {
      const parentId = input.parentCategoryId
        ? this.uuid(input.parentCategoryId, 'Parent category ID')
        : null;

      if (parentId === id) {
        throw new BadRequestException(
          'A category cannot be its own parent.',
        );
      }

      if (parentId) {
        await this.requireCategory(parentId);
        await this.preventCategoryCycle(id, parentId);
      }

      patch.parentCategoryId = parentId;
    }

    if (Object.keys(patch).length === 0) {
      throw new BadRequestException('No category changes were supplied.');
    }

    try {
      return await this.databaseService.db.transaction(async (tx) => {
        const [updated] = await tx
          .update(categories)
          .set({
            ...patch,
            updatedAt: new Date(),
          })
          .where(eq(categories.id, id))
          .returning();

        await this.audit(
          tx,
          adminUserId,
          'catalogue.category.updated',
          'category',
          id,
          before,
          updated,
        );

        return updated;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new ConflictException('Category slug already exists.');
      }

      throw error;
    }
  }

  private async preventCategoryCycle(
    categoryId: string,
    proposedParentId: string,
  ) {
    let currentId: string | null = proposedParentId;
    const visited = new Set<string>();

    while (currentId) {
      if (currentId === categoryId || visited.has(currentId)) {
        throw new BadRequestException(
          'This parent selection would create a category cycle.',
        );
      }

      visited.add(currentId);

      const [parent] = await this.databaseService.db
        .select({
          parentCategoryId: categories.parentCategoryId,
        })
        .from(categories)
        .where(eq(categories.id, currentId))
        .limit(1);

      currentId = parent?.parentCategoryId ?? null;
    }
  }

  // ---------------------------------------------------------
  // BRANDS
  // ---------------------------------------------------------

  async getBrands(adminUserId: string) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.view',
    );

    return this.databaseService.db
      .select()
      .from(brands)
      .orderBy(asc(brands.name));
  }

  async createBrand(adminUserId: string, input: Input) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const name = this.requiredText(input.name, 'Brand name');

    try {
      return await this.databaseService.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(brands)
          .values({
            name,
            slug: this.slug(input.slug, name),
            description: this.optionalText(input.description),
            logoUrl: this.optionalText(input.logoUrl),
            websiteUrl: this.optionalText(input.websiteUrl),
            isActive: input.isActive !== false,
          })
          .returning();

        await this.audit(
          tx,
          adminUserId,
          'catalogue.brand.created',
          'brand',
          created.id,
          null,
          created,
        );

        return created;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new ConflictException('Brand slug already exists.');
      }

      throw error;
    }
  }

  async updateBrand(
    adminUserId: string,
    brandId: string,
    input: Input,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const id = this.uuid(brandId, 'Brand ID');

    const [before] = await this.databaseService.db
      .select()
      .from(brands)
      .where(eq(brands.id, id))
      .limit(1);

    if (!before) {
      throw new NotFoundException('Brand not found.');
    }

    const patch: Record<string, unknown> = {};

    if (input.name !== undefined) {
      patch.name = this.requiredText(input.name, 'Brand name');
    }

    if (input.slug !== undefined) {
      patch.slug = this.slug(input.slug, before.name);
    }

    if (input.description !== undefined) {
      patch.description = this.optionalText(input.description);
    }

    if (input.logoUrl !== undefined) {
      patch.logoUrl = this.optionalText(input.logoUrl);
    }

    if (input.websiteUrl !== undefined) {
      patch.websiteUrl = this.optionalText(input.websiteUrl);
    }

    if (input.isActive !== undefined) {
      if (typeof input.isActive !== 'boolean') {
        throw new BadRequestException('isActive must be true or false.');
      }

      patch.isActive = input.isActive;
    }

    if (!Object.keys(patch).length) {
      throw new BadRequestException('No brand changes were supplied.');
    }

    try {
      return await this.databaseService.db.transaction(async (tx) => {
        const [updated] = await tx
          .update(brands)
          .set({
            ...patch,
            updatedAt: new Date(),
          })
          .where(eq(brands.id, id))
          .returning();

        await this.audit(
          tx,
          adminUserId,
          'catalogue.brand.updated',
          'brand',
          id,
          before,
          updated,
        );

        return updated;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new ConflictException('Brand slug already exists.');
      }

      throw error;
    }
  }

  // ---------------------------------------------------------
  // PRODUCTS
  // ---------------------------------------------------------

  async getProducts(
    adminUserId: string,
    search?: string,
    status?: string,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.view',
    );

    const conditions: SQL[] = [];

    if (search?.trim()) {
      const pattern = `%${search.trim()}%`;

      conditions.push(
        or(
          ilike(products.name, pattern),
          ilike(products.slug, pattern),
        )!,
      );
    }

    if (
      status &&
      ['draft', 'active', 'archived'].includes(status)
    ) {
      conditions.push(
        eq(products.status, status as 'draft' | 'active' | 'archived'),
      );
    }

    const rows = await this.databaseService.db
      .select({
        product: products,
        category: categories,
        brand: brands,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(products.createdAt));

    const productIds = rows.map((row) => row.product.id);

    if (!productIds.length) {
      return [];
    }

    const images = await this.databaseService.db
      .select()
      .from(productImages)
      .where(inArray(productImages.productId, productIds))
      .orderBy(asc(productImages.sortOrder));

    const imageMap = new Map<string, typeof images>();

    for (const image of images) {
      const current = imageMap.get(image.productId) ?? [];
      current.push(image);
      imageMap.set(image.productId, current);
    }

    return rows.map((row) => ({
      ...row,
      images: imageMap.get(row.product.id) ?? [],
    }));
  }

  async createProduct(adminUserId: string, input: Input) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const name = this.requiredText(input.name, 'Product name');
    const categoryId = this.uuid(input.categoryId, 'Category ID');

    await this.requireCategory(categoryId, true);

    const brandId = input.brandId
      ? this.uuid(input.brandId, 'Brand ID')
      : null;

    if (brandId) {
      const [brand] = await this.databaseService.db
        .select()
        .from(brands)
        .where(and(eq(brands.id, brandId), eq(brands.isActive, true)))
        .limit(1);

      if (!brand) {
        throw new BadRequestException('Selected brand is not active.');
      }
    }

    const metadata =
      input.metadata &&
      typeof input.metadata === 'object' &&
      !Array.isArray(input.metadata)
        ? input.metadata as Record<string, unknown>
        : {};

    try {
      return await this.databaseService.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(products)
          .values({
            name,
            slug: this.slug(input.slug, name),
            categoryId,
            brandId,
            shortDescription: this.optionalText(input.shortDescription),
            description: this.optionalText(input.description),
            status:
              input.status === 'active' || input.status === 'archived'
                ? input.status
                : 'draft',
            metadata,
            createdBy: adminUserId,
          })
          .returning();

        await this.audit(
          tx,
          adminUserId,
          'catalogue.product.created',
          'product',
          created.id,
          null,
          created,
        );

        return created;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new ConflictException('Product slug already exists.');
      }

      throw error;
    }
  }

  async updateProduct(
    adminUserId: string,
    productId: string,
    input: Input,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const id = this.uuid(productId, 'Product ID');

    const [before] = await this.databaseService.db
      .select()
      .from(products)
      .where(eq(products.id, id))
      .limit(1);

    if (!before) {
      throw new NotFoundException('Product not found.');
    }

    const patch: Record<string, unknown> = {};

    if (input.name !== undefined) {
      patch.name = this.requiredText(input.name, 'Product name');
    }

    if (input.slug !== undefined) {
      patch.slug = this.slug(input.slug, before.name);
    }

    if (input.categoryId !== undefined) {
      const categoryId = this.uuid(input.categoryId, 'Category ID');

      await this.requireCategory(categoryId, true);
      patch.categoryId = categoryId;
    }

    if (input.brandId !== undefined) {
      const brandId = input.brandId
        ? this.uuid(input.brandId, 'Brand ID')
        : null;

      if (brandId) {
        const [brand] = await this.databaseService.db
          .select()
          .from(brands)
          .where(and(eq(brands.id, brandId), eq(brands.isActive, true)))
          .limit(1);

        if (!brand) {
          throw new BadRequestException('Selected brand is not active.');
        }
      }

      patch.brandId = brandId;
    }

    if (input.shortDescription !== undefined) {
      patch.shortDescription = this.optionalText(input.shortDescription);
    }

    if (input.description !== undefined) {
      patch.description = this.optionalText(input.description);
    }

    if (input.metadata !== undefined) {
      if (
        !input.metadata ||
        typeof input.metadata !== 'object' ||
        Array.isArray(input.metadata)
      ) {
        throw new BadRequestException('metadata must be an object.');
      }

      patch.metadata = input.metadata;
    }

    if (input.status !== undefined) {
      if (!['draft', 'active', 'archived'].includes(String(input.status))) {
        throw new BadRequestException('Invalid product status.');
      }

      patch.status = input.status;
    }

    if (!Object.keys(patch).length) {
      throw new BadRequestException('No product changes were supplied.');
    }

    try {
      return await this.databaseService.db.transaction(async (tx) => {
        const [updated] = await tx
          .update(products)
          .set({
            ...patch,
            updatedAt: new Date(),
          })
          .where(eq(products.id, id))
          .returning();

        await this.audit(
          tx,
          adminUserId,
          'catalogue.product.updated',
          'product',
          id,
          before,
          updated,
        );

        return updated;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new ConflictException('Product slug already exists.');
      }

      throw error;
    }
  }


  async deleteBrand(adminUserId: string, brandId: string) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const id = this.uuid(brandId, 'Brand ID');

    const [before] = await this.databaseService.db
      .select()
      .from(brands)
      .where(eq(brands.id, id))
      .limit(1);

    if (!before) {
      throw new NotFoundException('Brand not found.');
    }

    return this.databaseService.db.transaction(async (tx) => {
      await tx.delete(brands).where(eq(brands.id, id));

      await this.audit(
        tx,
        adminUserId,
        'catalogue.brand.deleted',
        'brand',
        id,
        before,
        null,
      );

      return { success: true, message: 'Brand deleted.' };
    });
  }

  async archiveProduct(adminUserId: string, productId: string) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const id = this.uuid(productId, 'Product ID');

    const [before] = await this.databaseService.db
      .select()
      .from(products)
      .where(eq(products.id, id))
      .limit(1);

    if (!before) {
      throw new NotFoundException('Product not found.');
    }

    if (before.status === 'archived') {
      return { success: true, message: 'Product is already archived.' };
    }

    return this.databaseService.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(products)
        .set({ status: 'archived', updatedAt: new Date() })
        .where(eq(products.id, id))
        .returning();

      await this.audit(
        tx,
        adminUserId,
        'catalogue.product.archived',
        'product',
        id,
        before,
        updated,
      );

      return updated;
    });
  }
  async addProductImage(
    adminUserId: string,
    productId: string,
    input: Record<string, unknown>,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const id = this.uuid(productId, 'Product ID');

    const [product] = await this.databaseService.db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, id))
      .limit(1);

    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    const imageUrl =
      typeof input.imageUrl === 'string' ? input.imageUrl.trim() : '';

    if (!imageUrl) {
      throw new BadRequestException('An image URL is required.');
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(imageUrl);
    } catch {
      throw new BadRequestException('A valid image URL is required.');
    }

    if (parsedUrl.protocol !== 'https:') {
      throw new BadRequestException('Image URL must use HTTPS.');
    }

    const altText =
      typeof input.altText === 'string' && input.altText.trim()
        ? input.altText.trim()
        : null;

    const sortOrder =
      input.sortOrder === undefined ? 0 : Number(input.sortOrder);

    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      throw new BadRequestException(
        'Sort order must be a non-negative integer.',
      );
    }

    const optionalText = (field: string, maxLength: number) => {
      const value = input[field];

      if (value === undefined || value === null || value === '') {
        return null;
      }

      if (typeof value !== 'string' || value.trim().length > maxLength) {
        throw new BadRequestException(`${field} is invalid or too long.`);
      }

      return value.trim() || null;
    };

    const sourceUrl = optionalText('sourceUrl', 2048);
    const creator = optionalText('creator', 500);
    const licenseName = optionalText('licenseName', 200);
    const licenseUrl = optionalText('licenseUrl', 2048);
    const attributionText = optionalText('attributionText', 1000);

    for (const [field, value] of [
      ['Source URL', sourceUrl],
      ['Licence URL', licenseUrl],
    ] as const) {
      if (value) {
        let parsed: URL;

        try {
          parsed = new URL(value);
        } catch {
          throw new BadRequestException(`${field} must be a valid URL.`);
        }

        if (parsed.protocol !== 'https:') {
          throw new BadRequestException(`${field} must use HTTPS.`);
        }
      }
    }

    return this.databaseService.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(productImages)
        .values({
          productId: id,
          imageUrl,
          altText,
          sourceUrl,
          creator,
          licenseName,
          licenseUrl,
          attributionText,
          commercialUseStatus: 'approved',
          sortOrder,
        })
        .returning();

      await this.audit(
        tx,
        adminUserId,
        'catalogue.product.image.created',
        'product_image',
        created.id,
        null,
        created,
      );

      return created;
    });
  }


  // ---------------------------------------------------------
  async updateProductImageRights(
    adminUserId: string,
    imageId: string,
    input: Record<string, unknown>,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const id = this.uuid(imageId, 'Image ID');
    const status = input.commercialUseStatus;

    if (status !== 'approved' && status !== 'rejected') {
      throw new BadRequestException(
        'Status must be approved or rejected.',
      );
    }

    const [before] = await this.databaseService.db
      .select()
      .from(productImages)
      .where(eq(productImages.id, id))
      .limit(1);

    if (!before) {
      throw new NotFoundException('Product image not found.');
    }

    return this.databaseService.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(productImages)
        .set({ commercialUseStatus: status })
        .where(eq(productImages.id, id))
        .returning();

      await this.audit(
        tx,
        adminUserId,
        status === 'approved'
          ? 'catalogue.product.image.rights.approved'
          : 'catalogue.product.image.rights.rejected',
        'product_image',
        id,
        before,
        updated,
      );

      return updated;
    });
  }

  // VARIANTS
  // ---------------------------------------------------------

  async getVariants(adminUserId: string, productId: string) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.view',
    );

    const id = this.uuid(productId, 'Product ID');

    const [product] = await this.databaseService.db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, id))
      .limit(1);

    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    return this.databaseService.db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, id))
      .orderBy(asc(productVariants.sortOrder), asc(productVariants.name));
  }

  async createVariant(
    adminUserId: string,
    productId: string,
    input: Input,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const id = this.uuid(productId, 'Product ID');

    const [product] = await this.databaseService.db
      .select()
      .from(products)
      .where(eq(products.id, id))
      .limit(1);

    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    const sku = this.requiredText(input.sku, 'SKU');
    const name = this.requiredText(input.name, 'Variant name');

    const attributes =
      input.attributes &&
      typeof input.attributes === 'object' &&
      !Array.isArray(input.attributes)
        ? input.attributes as Record<string, unknown>
        : {};

    try {
      return await this.databaseService.db.transaction(async (tx) => {
        const isDefault = input.isDefault === true;

        if (isDefault) {
          await tx
            .update(productVariants)
            .set({ isDefault: false, updatedAt: new Date() })
            .where(eq(productVariants.productId, id));
        }

        const [created] = await tx
          .insert(productVariants)
          .values({
            productId: id,
            sku,
            name,
            attributes,
            isDefault,
            status: input.status === 'inactive' ? 'inactive' : 'active',
            sortOrder: Number.isInteger(input.sortOrder)
              ? Number(input.sortOrder)
              : 0,
          })
          .returning();

        await this.audit(
          tx,
          adminUserId,
          'catalogue.variant.created',
          'product_variant',
          created.id,
          null,
          created,
        );

        return created;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new ConflictException(
          'SKU already exists or the product already has a default variant.',
        );
      }

      throw error;
    }
  }

  async updateVariant(
    adminUserId: string,
    variantId: string,
    input: Input,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const id = this.uuid(variantId, 'Variant ID');

    const [before] = await this.databaseService.db
      .select()
      .from(productVariants)
      .where(eq(productVariants.id, id))
      .limit(1);

    if (!before) {
      throw new NotFoundException('Variant not found.');
    }

    const patch: Record<string, unknown> = {};

    if (input.sku !== undefined) {
      patch.sku = this.requiredText(input.sku, 'SKU');
    }

    if (input.name !== undefined) {
      patch.name = this.requiredText(input.name, 'Variant name');
    }

    if (input.attributes !== undefined) {
      if (
        !input.attributes ||
        typeof input.attributes !== 'object' ||
        Array.isArray(input.attributes)
      ) {
        throw new BadRequestException('attributes must be an object.');
      }

      patch.attributes = input.attributes;
    }

    if (input.status !== undefined) {
      if (!['active', 'inactive'].includes(String(input.status))) {
        throw new BadRequestException('Invalid variant status.');
      }

      patch.status = input.status;
    }

    if (input.sortOrder !== undefined) {
      const sortOrder = Number(input.sortOrder);

      if (!Number.isInteger(sortOrder)) {
        throw new BadRequestException('sortOrder must be an integer.');
      }

      patch.sortOrder = sortOrder;
    }

    if (input.isDefault !== undefined) {
      if (typeof input.isDefault !== 'boolean') {
        throw new BadRequestException('isDefault must be true or false.');
      }

      patch.isDefault = input.isDefault;
    }

    if (!Object.keys(patch).length) {
      throw new BadRequestException('No variant changes were supplied.');
    }

    try {
      return await this.databaseService.db.transaction(async (tx) => {
        if (patch.isDefault === true) {
          await tx
            .update(productVariants)
            .set({ isDefault: false, updatedAt: new Date() })
            .where(eq(productVariants.productId, before.productId));
        }

        const [updated] = await tx
          .update(productVariants)
          .set({
            ...patch,
            updatedAt: new Date(),
          })
          .where(eq(productVariants.id, id))
          .returning();

        await this.audit(
          tx,
          adminUserId,
          'catalogue.variant.updated',
          'product_variant',
          id,
          before,
          updated,
        );

        return updated;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new ConflictException('SKU already exists.');
      }

      throw error;
    }
  }

  // ---------------------------------------------------------
  // COUNTRIES AND COUNTRY-SPECIFIC WHOLESALE PRICES
  // ---------------------------------------------------------

  async getCountries(adminUserId: string) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.view',
    );

    return this.databaseService.db
      .select()
      .from(countries)
      .orderBy(asc(countries.name));
  }

  async setCountryPrice(
    adminUserId: string,
    variantId: string,
    input: Input,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.price.manage',
    );

    const productVariantId = this.uuid(variantId, 'Variant ID');
    const countryId = this.uuid(input.countryId, 'Country ID');

    const priceText = String(input.priceUsdt ?? '').trim();

    if (!/^\d+(\.\d{1,8})?$/.test(priceText)) {
      throw new BadRequestException(
        'priceUsdt must be a positive number with up to 8 decimal places.',
      );
    }

    if (Number(priceText) <= 0 || !Number.isFinite(Number(priceText))) {
      throw new BadRequestException('Price must be greater than zero.');
    }

    const effectiveFrom = input.effectiveFrom
      ? new Date(String(input.effectiveFrom))
      : new Date();

    if (Number.isNaN(effectiveFrom.getTime())) {
      throw new BadRequestException('Invalid effectiveFrom date.');
    }

    const [variant] = await this.databaseService.db
      .select()
      .from(productVariants)
      .where(eq(productVariants.id, productVariantId))
      .limit(1);

    if (!variant) {
      throw new NotFoundException('Product variant not found.');
    }

    const [country] = await this.databaseService.db
      .select()
      .from(countries)
      .where(eq(countries.id, countryId))
      .limit(1);

    if (!country) {
      throw new NotFoundException('Country not found.');
    }

    return this.databaseService.db.transaction(async (tx) => {
      const [latest] = await tx
        .select()
        .from(productVariantCountryPrices)
        .where(
          and(
            eq(productVariantCountryPrices.productVariantId, productVariantId),
            eq(productVariantCountryPrices.countryId, countryId),
          ),
        )
        .orderBy(desc(productVariantCountryPrices.effectiveFrom))
        .limit(1);

      if (latest) {
        if (effectiveFrom <= latest.effectiveFrom) {
          throw new ConflictException(
            'The new price must start after the latest price record.',
          );
        }

        if (
          latest.effectiveUntil &&
          effectiveFrom < latest.effectiveUntil
        ) {
          throw new ConflictException(
            'The new price overlaps an existing price period.',
          );
        }

        if (!latest.effectiveUntil) {
          await tx
            .update(productVariantCountryPrices)
            .set({ effectiveUntil: effectiveFrom })
            .where(eq(productVariantCountryPrices.id, latest.id));
        }
      }

      const [created] = await tx
        .insert(productVariantCountryPrices)
        .values({
          productVariantId,
          countryId,
          priceUsdt: priceText,
          effectiveFrom,
          createdBy: adminUserId,
          internalNotes: this.optionalText(input.internalNotes),
        })
        .returning();

      await this.audit(
        tx,
        adminUserId,
        'catalogue.country_price.created',
        'product_variant_country_price',
        created.id,
        latest ?? null,
        created,
      );

      return created;
    });
  }

  async getVariantPrices(
    adminUserId: string,
    variantId: string,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.view',
    );

    const id = this.uuid(variantId, 'Variant ID');

    return this.databaseService.db
      .select({
        price: productVariantCountryPrices,
        country: countries,
      })
      .from(productVariantCountryPrices)
      .innerJoin(
        countries,
        eq(productVariantCountryPrices.countryId, countries.id),
      )
      .where(eq(productVariantCountryPrices.productVariantId, id))
      .orderBy(desc(productVariantCountryPrices.effectiveFrom));
  }

  // ---------------------------------------------------------
  // RESELLER CATALOGUE
  // ---------------------------------------------------------

  async getResellerCatalogue(
    userId: string,
    countryIdValue: string,
    search?: string,
  ) {
    const countryId = this.uuid(countryIdValue, 'Country ID');

    const [resellerRole] = await this.databaseService.db
      .select({ userId: userRoles.userId })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(
        and(
          eq(userRoles.userId, userId),
          eq(roles.slug, 'reseller'),
        ),
      )
      .limit(1);

    if (!resellerRole) {
      throw new BadRequestException(
        'Only approved resellers can access the reseller catalogue.',
      );
    }

    const now = new Date();

    const conditions: SQL[] = [
      eq(products.status, 'active'),
      eq(categories.status, 'active'),
      eq(productVariants.status, 'active'),
      eq(productVariantCountryPrices.countryId, countryId),
      lte(productVariantCountryPrices.effectiveFrom, now),
      or(
        isNull(productVariantCountryPrices.effectiveUntil),
        gt(productVariantCountryPrices.effectiveUntil, now),
      )!,
    ];

    if (search?.trim()) {
      const pattern = `%${search.trim()}%`;

      conditions.push(
        or(
          ilike(products.name, pattern),
          ilike(productVariants.name, pattern),
          ilike(productVariants.sku, pattern),
        )!,
      );
    }

    const rows = await this.databaseService.db
      .select({
        product: products,
        category: categories,
        brand: brands,
        variant: productVariants,
        price: productVariantCountryPrices,
      })
      .from(productVariantCountryPrices)
      .innerJoin(
        productVariants,
        eq(productVariantCountryPrices.productVariantId, productVariants.id),
      )
      .innerJoin(products, eq(productVariants.productId, products.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(and(...conditions))
      .orderBy(asc(products.name), asc(productVariants.sortOrder));

    const productIds = [...new Set(rows.map((row) => row.product.id))];

    const images = productIds.length
      ? await this.databaseService.db
          .select()
          .from(productImages)
          .orderBy(asc(productImages.sortOrder))
      : [];

    const imageMap = new Map<string, typeof images>();

    for (const image of images) {
      if (!productIds.includes(image.productId)) {
        continue;
      }

      const current = imageMap.get(image.productId) ?? [];
      current.push(image);
      imageMap.set(image.productId, current);
    }

    return {
      countryId,
      products: rows.map((row) => ({
        ...row,
        images: imageMap.get(row.product.id) ?? [],
      })),
    };
  }
}
