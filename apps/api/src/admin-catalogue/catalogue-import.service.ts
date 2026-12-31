import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import ExcelJS from 'exceljs';
import { inArray } from 'drizzle-orm';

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
} from '../db/schema.js';
import { PermissionsService } from '../permissions/permissions.service.js';

type NormalizedRow = {
  rowNumber: number;
  productName: string;
  productSlug: string;
  categoryName: string;
  brandName: string | null;
  shortDescription: string | null;
  description: string | null;
  productMetadata: Record<string, unknown>;
  sku: string;
  variantName: string;
  attributes: Record<string, unknown>;
  countryIso2: string | null;
  priceUsdt: string | null;
  effectiveFrom: string | null;
  internalNotes: string | null;
  imageUrl: string | null;
  imageAltText: string | null;
  imageSourceUrl: string | null;
  imageCreator: string | null;
  imageLicenseName: string | null;
  imageLicenseUrl: string | null;
  imageAttributionText: string | null;
};

type ImportIssue = {
  row: number;
  field: string;
  message: string;
};

const HEADERS = [
  { header: 'Product Name', key: 'product_name' },
  { header: 'Brand', key: 'brand_name' },
  { header: 'Category', key: 'category_name' },
  { header: 'Model / Variant', key: 'variant_name' },
  { header: 'SKU', key: 'variant_sku' },
  { header: 'Country', key: 'country' },
  { header: 'Wholesale Price (USDT)', key: 'price_usdt' },
  { header: 'Retail Price', key: 'retail_price' },
];

const MAX_ROWS = 5000;

@Injectable()
export class CatalogueImportService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private text(value: unknown): string {
    if (value === undefined || value === null) return '';
    return String(value).trim();
  }

  private slug(value: string): string {
    return value
      .trim()
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  async generateTemplate(adminUserId: string): Promise<Buffer> {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.view',
    );

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'MercaLoop';
    workbook.subject = 'Simple bulk catalogue import template';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Catalogue');
    sheet.views = [{ state: 'frozen', ySplit: 1 }];

    sheet.columns = HEADERS.map((item) => ({
      header: item.header,
      key: item.key,
      width: Math.max(20, item.header.length + 5),
    }));

    sheet.getRow(1).font = {
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF17231B' },
    };
    sheet.autoFilter = {
      from: 'A1',
      to: 'H1',
    };

    const instructions = workbook.addWorksheet('Instructions');
    instructions.addRows([
      ['MercaLoop â€” Simple Catalogue Import'],
      ['Fill in the Catalogue sheet. Do not rename its columns.'],
      ['Required: Product Name, Category, Model / Variant and SKU.'],
      ['Brand is optional. If supplied, it must already exist and be active.'],
      ['Use an existing active category.'],
      ['Country can be a country name or a two-letter code, for example Pakistan or PK.'],
      ['Wholesale Price (USDT) is the reseller entitlement price, not the local retail price.'],
      ['Country and Wholesale Price must either both be filled or both be blank.'],
      ['Leave Country and Wholesale Price blank if you are not ready to set a price.'],
      ['Repeat the same product and SKU on separate rows to add prices for different countries.'],
      ['For repeated SKU rows, keep the product, brand, category and variant details identical.'],
      ['Retail Price is reference information only. It is not saved to the catalogue.'],
      ['Products imported through this workbook are created with Draft status.'],
      ['Existing SKUs and existing product slugs are not overwritten.'],
      ['The importer does not automatically create missing categories or brands.'],
      ['Maximum 5,000 data rows per workbook.'],
      ['Review the preview and validation results before confirming an import.'],
    ]);

    instructions.getColumn(1).width = 115;
    instructions.getColumn(1).alignment = { wrapText: true };
    instructions.getRow(1).font = { bold: true, size: 14 };

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async previewFile(adminUserId: string, buffer: Buffer) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    if (!Buffer.isBuffer(buffer) || buffer.length > 5 * 1024 * 1024) {
      throw new BadRequestException(
        'The workbook must be no larger than 5 MB.',
      );
    }

    if (
      buffer.length < 4 ||
      buffer[0] !== 0x50 ||
      buffer[1] !== 0x4b
    ) {
      throw new BadRequestException('Please upload a valid .xlsx file.');
    }

    const workbook = new ExcelJS.Workbook();

    try {
      await workbook.xlsx.load(buffer as any);
    } catch {
      throw new BadRequestException(
        'ExcelJS could not read this workbook. Please use the supplied .xlsx template.',
      );
    }

    const sheet = workbook.getWorksheet('Catalogue');

    if (!sheet) {
      throw new BadRequestException(
        'The workbook must contain a sheet named Catalogue.',
      );
    }

    if (sheet.rowCount < 2) {
      throw new BadRequestException('The workbook contains no data rows.');
    }

    if (sheet.rowCount - 1 > MAX_ROWS) {
      throw new BadRequestException(
        `A maximum of ${MAX_ROWS} data rows is allowed per import.`,
      );
    }

    const firstRow = sheet.getRow(1);

    for (let index = 0; index < HEADERS.length; index += 1) {
      const actual = this.text(firstRow.getCell(index + 1).value)
        .toLowerCase();

      if (actual !== HEADERS[index].header.toLowerCase()) {
        throw new BadRequestException(
          `Column ${index + 1} must be "${HEADERS[index].header}". Download a fresh template if needed.`,
        );
      }
    }

    const rows: Record<string, string>[] = [];

    sheet.eachRow((excelRow, rowNumber) => {
      if (rowNumber === 1) return;

      const row: Record<string, string> = {};
      let hasContent = false;

      HEADERS.forEach((item, index) => {
        const cell = excelRow.getCell(index + 1);
        const value = cell.text?.trim() ?? '';

        row[item.key] = value;
        if (value) hasContent = true;
      });

      if (hasContent) rows.push(row);
    });

    return this.previewRows(adminUserId, rows);
  }

  async previewRows(adminUserId: string, inputRows: unknown[]) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    if (
      !Array.isArray(inputRows) ||
      inputRows.length === 0 ||
      inputRows.length > MAX_ROWS
    ) {
      throw new BadRequestException(
        `Provide between 1 and ${MAX_ROWS} catalogue rows.`,
      );
    }

    const issues: ImportIssue[] = [];
    const normalized: NormalizedRow[] = [];

    for (let index = 0; index < inputRows.length; index += 1) {
      const source = inputRows[index];

      if (
        typeof source !== 'object' ||
        source === null ||
        Array.isArray(source)
      ) {
        issues.push({
          row: index + 2,
          field: 'row',
          message: 'Invalid row data.',
        });
        continue;
      }

      const raw = source as Record<string, unknown>;

      const get = (...keys: string[]) => {
        for (const key of keys) {
          if (raw[key] !== undefined) {
            return this.text(raw[key]);
          }
        }
        return '';
      };

      const rowNumber = Number(raw.rowNumber) || index + 2;

      const getObject = (...keys: string[]): Record<string, unknown> => {
        for (const key of keys) {
          const value = raw[key];

          if (value === undefined || value === null || value === '') {
            continue;
          }

          let parsed: unknown = value;

          if (typeof value === 'string') {
            try {
              parsed = JSON.parse(value);
            } catch {
              issues.push({
                row: rowNumber,
                field: key,
                message: 'Structured product data must contain valid JSON.',
              });
              return {};
            }
          }

          if (
            typeof parsed !== 'object' ||
            parsed === null ||
            Array.isArray(parsed)
          ) {
            issues.push({
              row: rowNumber,
              field: key,
              message: 'Structured product data must be a JSON object.',
            });
            return {};
          }

          const serialized = JSON.stringify(parsed);

          if (!serialized || serialized.length > 20000) {
            issues.push({
              row: rowNumber,
              field: key,
              message: 'Structured product data cannot exceed 20 KB.',
            });
            return {};
          }

          return parsed as Record<string, unknown>;
        }

        return {};
      };

      const productName = get('product_name', 'productName');
      const productSlug = this.slug(
        get('product_slug', 'productSlug') || productName,
      );
      const categoryName = get(
        'category_name',
        'categoryName',
        'category',
      );
      const brandName =
        get('brand_name', 'brandName', 'brand') || null;

      const sku = get('variant_sku', 'sku');
      const variantName = get(
        'variant_name',
        'variantName',
        'modelVariant',
        'model',
      );

      const countryInput = get(
        'country',
        'country_name',
        'countryName',
        'country_iso2',
        'countryIso2',
      );

      const countryIso2 = countryInput
        ? countryInput.toUpperCase()
        : null;

      const priceUsdt =
        get(
          'price_usdt',
          'priceUsdt',
          'wholesale_price_usdt',
          'wholesalePriceUsdt',
        ) || null;

      const effectiveFrom =
        get('effective_from', 'effectiveFrom') || null;

      if (!productName) {
        issues.push({
          row: rowNumber,
          field: 'Product Name',
          message: 'Product name is required.',
        });
      }

      if (!productSlug) {
        issues.push({
          row: rowNumber,
          field: 'Product Name',
          message: 'A valid product name is required to generate its slug.',
        });
      }

      if (!categoryName) {
        issues.push({
          row: rowNumber,
          field: 'Category',
          message: 'Category is required.',
        });
      }

      if (!sku) {
        issues.push({
          row: rowNumber,
          field: 'SKU',
          message: 'SKU is required.',
        });
      }

      if (!variantName) {
        issues.push({
          row: rowNumber,
          field: 'Model / Variant',
          message: 'Model or variant name is required.',
        });
      }

      if (Boolean(countryIso2) !== Boolean(priceUsdt)) {
        issues.push({
          row: rowNumber,
          field: 'Country / Wholesale Price',
          message:
            'Country and Wholesale Price must both be supplied, or both left blank.',
        });
      }

      if (priceUsdt) {
        if (
          !/^\d{1,12}(\.\d{1,8})?$/.test(priceUsdt) ||
          Number(priceUsdt) <= 0
        ) {
          issues.push({
            row: rowNumber,
            field: 'Wholesale Price (USDT)',
            message:
              'Enter a positive USDT amount with no more than 8 decimal places.',
          });
        }
      }

      let effectiveDate: string | null = null;

      if (effectiveFrom) {
        const parsed = new Date(effectiveFrom);

        if (Number.isNaN(parsed.getTime())) {
          issues.push({
            row: rowNumber,
            field: 'Effective From',
            message: 'Enter a valid date or leave this field blank.',
          });
        } else {
          effectiveDate = parsed.toISOString();
        }
      }

      const imageUrlInput = get("image_url", "imageUrl").trim();
      const imageAltTextInput = get("image_alt_text", "imageAltText").trim();
      const imageSourceUrlInput = get("image_source_url", "imageSourceUrl").trim();
      const imageCreatorInput = get("image_creator", "imageCreator").trim();
      const imageLicenseNameInput = get("image_license_name", "imageLicenseName").trim();
      const imageLicenseUrlInput = get("image_license_url", "imageLicenseUrl").trim();
      const imageAttributionTextInput = get("image_attribution_text", "imageAttributionText").trim();

      for (const [field, value] of [
        ["Image source URL", imageSourceUrlInput],
        ["Image licence URL", imageLicenseUrlInput],
      ]) {
        if (value && (!/^https:\/\//i.test(value) || value.length > 2048)) {
          issues.push({
            row: rowNumber,
            field,
            message: `${field} must be an HTTPS URL no longer than 2048 characters.`,
          });
        }
      }

      const metadataLimits: [string, string, number][] = [
        ["Image creator", imageCreatorInput, 500],
        ["Image licence name", imageLicenseNameInput, 200],
        ["Image attribution", imageAttributionTextInput, 1000],
      ];

      for (const [field, value, limit] of metadataLimits) {
        if (value.length > limit) {
          issues.push({
            row: rowNumber,
            field,
            message: `${field} cannot exceed ${limit} characters.`,
          });
        }
      }

      if (
        imageUrlInput &&
        (!/^https:\/\//i.test(imageUrlInput) || imageUrlInput.length > 2048)
      ) {
        issues.push({
          row: rowNumber,
          field: "Image URL",
          message: "Image URL must be a valid HTTPS URL no longer than 2048 characters.",
        });
      }

      if (imageAltTextInput.length > 300) {
        issues.push({
          row: rowNumber,
          field: "Image alt text",
          message: "Image alt text cannot exceed 300 characters.",
        });
      }

      normalized.push({
        rowNumber,
        productName,
        productSlug,
        categoryName,
        brandName,
        shortDescription: get('short_description', 'shortDescription') || null,
        description: get('description') || null,
        productMetadata: getObject('product_metadata', 'productMetadata', 'metadata'),
        sku,
        variantName,
        attributes: getObject('variant_attributes', 'variantAttributes', 'attributes'),
        countryIso2,
        priceUsdt,
        effectiveFrom: effectiveDate,
        internalNotes: get('internal_price_notes', 'internalNotes') || null,
        imageUrl:
          imageUrlInput && /^https:\/\//i.test(imageUrlInput) && imageUrlInput.length <= 2048
            ? imageUrlInput
            : null,
        imageAltText: imageAltTextInput.slice(0, 300) || null,
        imageSourceUrl:
          imageSourceUrlInput && /^https:\/\//i.test(imageSourceUrlInput) && imageSourceUrlInput.length <= 2048
            ? imageSourceUrlInput
            : null,
        imageCreator: imageCreatorInput.slice(0, 500) || null,
        imageLicenseName: imageLicenseNameInput.slice(0, 200) || null,
        imageLicenseUrl:
          imageLicenseUrlInput && /^https:\/\//i.test(imageLicenseUrlInput) && imageLicenseUrlInput.length <= 2048
            ? imageLicenseUrlInput
            : null,
        imageAttributionText: imageAttributionTextInput.slice(0, 1000) || null,
      });
    }

    const categoryRows = await this.databaseService.db
      .select()
      .from(categories);

    const brandRows = await this.databaseService.db
      .select()
      .from(brands);

    const countryRows = await this.databaseService.db
      .select()
      .from(countries);

    const categoryMap = new Map(
      categoryRows
        .filter((item) => item.status === 'active')
        .map((item) => [item.name.toLowerCase(), item]),
    );

    const brandMap = new Map(
      brandRows
        .filter((item) => item.isActive)
        .map((item) => [item.name.toLowerCase(), item]),
    );

    // Country lookup accepts both ISO-2 codes and country names.
    const countryLookup = new Map<
      string,
      (typeof countryRows)[number]
    >();

    for (const country of countryRows) {
      countryLookup.set(country.iso2Code.toUpperCase(), country);
      countryLookup.set(country.name.toUpperCase(), country);
    }

    const skuList = [
      ...new Set(
        normalized.map((row) => row.sku).filter(Boolean),
      ),
    ];

    const existingVariants = skuList.length
      ? await this.databaseService.db
          .select({ sku: productVariants.sku })
          .from(productVariants)
          .where(inArray(productVariants.sku, skuList))
      : [];

    const existingSkuSet = new Set(
      existingVariants.map((item) => item.sku.toLowerCase()),
    );

    const slugList = [
      ...new Set(
        normalized.map((row) => row.productSlug).filter(Boolean),
      ),
    ];

    const existingProducts = slugList.length
      ? await this.databaseService.db
          .select({ slug: products.slug })
          .from(products)
          .where(inArray(products.slug, slugList))
      : [];

    const existingSlugSet = new Set(
      existingProducts.map((item) => item.slug.toLowerCase()),
    );

    const seenSku = new Map<string, NormalizedRow>();
    const seenCountryPrice = new Set<string>();
    const productDefinitions = new Map<string, NormalizedRow>();

    let hasPrices = false;

    for (const row of normalized) {
      const category = categoryMap.get(row.categoryName.toLowerCase());

      if (!category) {
        issues.push({
          row: row.rowNumber,
          field: 'Category',
          message: `Active category "${row.categoryName}" was not found.`,
        });
      }

      if (
        row.brandName &&
        !brandMap.has(row.brandName.toLowerCase())
      ) {
        issues.push({
          row: row.rowNumber,
          field: 'Brand',
          message: `Active brand "${row.brandName}" was not found.`,
        });
      }

      if (existingSkuSet.has(row.sku.toLowerCase())) {
        issues.push({
          row: row.rowNumber,
          field: 'SKU',
          message: `SKU "${row.sku}" already exists in the catalogue.`,
        });
      }

      if (existingSlugSet.has(row.productSlug.toLowerCase())) {
        issues.push({
          row: row.rowNumber,
          field: 'Product Name',
          message: `A product with generated slug "${row.productSlug}" already exists.`,
        });
      }

      const priorSku = seenSku.get(row.sku.toLowerCase());

      if (priorSku) {
        const consistent =
          priorSku.productSlug === row.productSlug &&
          priorSku.productName === row.productName &&
          priorSku.categoryName === row.categoryName &&
          priorSku.brandName === row.brandName &&
          priorSku.variantName === row.variantName;

        if (!consistent) {
          issues.push({
            row: row.rowNumber,
            field: 'SKU',
            message:
              'Repeated SKU rows must have identical product and variant details.',
          });
        }
      } else {
        seenSku.set(row.sku.toLowerCase(), row);
      }

      const productKey = row.productSlug.toLowerCase();
      const priorProduct = productDefinitions.get(productKey);

      if (priorProduct) {
        if (
          priorProduct.productName !== row.productName ||
          priorProduct.categoryName !== row.categoryName ||
          priorProduct.brandName !== row.brandName
        ) {
          issues.push({
            row: row.rowNumber,
            field: 'Product Name',
            message:
              'Rows for the same product must have consistent product, brand and category details.',
          });
        }
      } else {
        productDefinitions.set(productKey, row);
      }

      if (row.countryIso2) {
        const country = countryLookup.get(row.countryIso2.toUpperCase());

        if (!country) {
          issues.push({
            row: row.rowNumber,
            field: 'Country',
            message: `Country "${row.countryIso2}" was not found. Use its full country name or ISO-2 code.`,
          });
        } else {
          row.countryIso2 = country.iso2Code.toUpperCase();
        }
      }

      if (row.countryIso2 && row.priceUsdt) {
        hasPrices = true;

        const priceKey =
          `${row.sku.toLowerCase()}::${row.countryIso2}`;

        if (seenCountryPrice.has(priceKey)) {
          issues.push({
            row: row.rowNumber,
            field: 'Country',
            message:
              `This SKU already has a price row for ${row.countryIso2}.`,
          });
        }

        seenCountryPrice.add(priceKey);
      }
    }

    if (hasPrices) {
      await this.permissionsService.requirePermission(
        adminUserId,
        'catalogue.price.manage',
      );
    }

    return {
      valid: issues.length === 0,
      summary: {
        spreadsheetRows: normalized.length,
        uniqueProducts: productDefinitions.size,
        uniqueVariants: seenSku.size,
        countryPriceRows: normalized.filter(
          (row) => row.countryIso2 && row.priceUsdt,
        ).length,
        errors: issues.length,
      },
      rows: normalized,
      issues,
    };
  }

  async confirmImport(
    adminUserId: string,
    inputRows: unknown[],
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.manage',
    );

    const preview = await this.previewRows(adminUserId, inputRows);

    if (!preview.valid) {
      throw new BadRequestException({
        message:
          'Import validation failed. No catalogue records were saved.',
        issues: preview.issues,
      });
    }

    const categoryRows = await this.databaseService.db
      .select()
      .from(categories);

    const brandRows = await this.databaseService.db
      .select()
      .from(brands);

    const countryRows = await this.databaseService.db
      .select()
      .from(countries);

    const categoryMap = new Map(
      categoryRows.map((item) => [item.name.toLowerCase(), item]),
    );

    const brandMap = new Map(
      brandRows.map((item) => [item.name.toLowerCase(), item]),
    );

    const countryMap = new Map(
      countryRows.map((item) => [
        item.iso2Code.toUpperCase(),
        item,
      ]),
    );

    const rows = preview.rows as NormalizedRow[];

    try {
      const result = await this.databaseService.db.transaction(
        async (tx: any) => {
          const productIds = new Map<string, string>();
          const variantIds = new Map<string, string>();

          let productCount = 0;
          let variantCount = 0;
          let priceCount = 0;
          let imageCount = 0;

          for (const row of rows) {
            const productKey = row.productSlug.toLowerCase();

            if (!productIds.has(productKey)) {
              const category = categoryMap.get(
                row.categoryName.toLowerCase(),
              );

              const brand = row.brandName
                ? brandMap.get(row.brandName.toLowerCase())
                : null;

              if (!category) {
                throw new ConflictException(
                  'A category changed during import. Please preview again.',
                );
              }

              const [createdProduct] = await tx
                .insert(products)
                .values({
                  categoryId: category.id,
                  brandId: brand?.id ?? null,
                  name: row.productName,
                  slug: row.productSlug,
                  shortDescription: row.shortDescription,
                  description: row.description,
                  status: 'draft',
                  metadata: row.productMetadata,
                  createdBy: adminUserId,
                })
                .returning({ id: products.id });

              productIds.set(productKey, createdProduct.id);
              productCount += 1;

              if (row.imageUrl) {
                const [createdImage] = await tx
                  .insert(productImages)
                  .values({
                    productId: createdProduct.id,
                    imageUrl: row.imageUrl,
                    altText: row.imageAltText,
                    sourceUrl: row.imageSourceUrl,
                    creator: row.imageCreator,
                    licenseName: row.imageLicenseName,
                    licenseUrl: row.imageLicenseUrl,
                    attributionText: row.imageAttributionText,
                    commercialUseStatus: 'review_required',
                    sortOrder: 0,
                  })
                  .returning({ id: productImages.id });

                imageCount += 1;

                await tx.insert(adminAuditLogs).values({
                  actorUserId: adminUserId,
                  action: "catalogue.bulk_import.product_image_created",
                  targetType: "product_image",
                  targetId: createdImage.id,
                  beforeData: null,
                  afterData: {
                    productId: createdProduct.id,
                    imageUrl: row.imageUrl,
                    importType: "bulk",
                  },
                });
              }

              await tx.insert(adminAuditLogs).values({
                actorUserId: adminUserId,
                action: 'catalogue.bulk_import.product_created',
                targetType: 'product',
                targetId: createdProduct.id,
                beforeData: null,
                afterData: {
                  name: row.productName,
                  slug: row.productSlug,
                  status: 'draft',
                  importType: 'bulk',
                },
              });
            }

            const skuKey = row.sku.toLowerCase();

            if (!variantIds.has(skuKey)) {
              const [createdVariant] = await tx
                .insert(productVariants)
                .values({
                  productId: productIds.get(productKey)!,
                  sku: row.sku,
                  name: row.variantName,
                  attributes: row.attributes,
                  isDefault: false,
                  status: 'active',
                })
                .returning({ id: productVariants.id });

              variantIds.set(skuKey, createdVariant.id);
              variantCount += 1;

              await tx.insert(adminAuditLogs).values({
                actorUserId: adminUserId,
                action: 'catalogue.bulk_import.variant_created',
                targetType: 'product_variant',
                targetId: createdVariant.id,
                beforeData: null,
                afterData: {
                  sku: row.sku,
                  name: row.variantName,
                  importType: 'bulk',
                },
              });
            }

            if (row.countryIso2 && row.priceUsdt) {
              const country = countryMap.get(row.countryIso2);

              if (!country) {
                throw new ConflictException(
                  'A country changed during import. Please preview again.',
                );
              }

              const [createdPrice] = await tx
                .insert(productVariantCountryPrices)
                .values({
                  productVariantId: variantIds.get(skuKey)!,
                  countryId: country.id,
                  priceUsdt: row.priceUsdt,
                  effectiveFrom: row.effectiveFrom
                    ? new Date(row.effectiveFrom)
                    : new Date(),
                  createdBy: adminUserId,
                  internalNotes: row.internalNotes,
                })
                .returning({
                  id: productVariantCountryPrices.id,
                });

              priceCount += 1;

              await tx.insert(adminAuditLogs).values({
                actorUserId: adminUserId,
                action: 'catalogue.bulk_import.country_price_created',
                targetType: 'product_variant_country_price',
                targetId: createdPrice.id,
                beforeData: null,
                afterData: {
                  sku: row.sku,
                  country: row.countryIso2,
                  priceUsdt: row.priceUsdt,
                  importType: 'bulk',
                },
              });
            }
          }

          return {
            productsCreated: productCount,
            variantsCreated: variantCount,
            countryPricesCreated: priceCount,
            imagesCreated: imageCount,
          };
        },
      );

      return {
        success: true,
        message: 'Catalogue import completed successfully.',
        ...result,
      };
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ConflictException
      ) {
        throw error;
      }

      throw new ConflictException(
        'The import could not be completed. The transaction was rolled back; no partial catalogue import was saved.',
      );
    }
  }
}
