import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import {
  adminAuditLogs,
  productVariants,
  supplierCostQuotes,
} from '../db/schema.js';
import { PermissionsService } from '../permissions/permissions.service.js';

type QuoteInput = Record<string, unknown>;

@Injectable()
export class SupplierCostsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private requiredText(
    value: unknown,
    field: string,
    maxLength = 250,
  ): string {
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(`${field} is required.`);
    }

    const result = value.trim();

    if (result.length > maxLength) {
      throw new BadRequestException(`${field} is too long.`);
    }

    return result;
  }

  private positiveAmount(value: unknown, field: string): string {
    const amount = String(value ?? '').trim();

    if (!/^\d+(\.\d{1,8})?$/.test(amount) || Number(amount) <= 0) {
      throw new BadRequestException(
        `${field} must be a positive number with up to 8 decimal places.`,
      );
    }

    return amount;
  }

  async getQuotes(adminUserId: string, variantId: string) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.supplier_cost.manage',
    );

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        variantId,
      )
    ) {
      throw new BadRequestException('A valid variant ID is required.');
    }

    const variant = await this.databaseService.db
      .select({
        id: productVariants.id,
        sku: productVariants.sku,
        name: productVariants.name,
      })
      .from(productVariants)
      .where(eq(productVariants.id, variantId))
      .limit(1);

    if (!variant.length) {
      throw new BadRequestException('Product variant was not found.');
    }

    const quotes = await this.databaseService.db
      .select()
      .from(supplierCostQuotes)
      .where(eq(supplierCostQuotes.productVariantId, variantId))
      .orderBy(
        desc(supplierCostQuotes.quoteDate),
        desc(supplierCostQuotes.createdAt),
      );

    return {
      variant: variant[0],
      quotes,
    };
  }

  async createQuote(adminUserId: string, body: QuoteInput) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'catalogue.supplier_cost.manage',
    );

    const variantId = this.requiredText(
      body.productVariantId,
      'Product variant ID',
      36,
    );

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        variantId,
      )
    ) {
      throw new BadRequestException('A valid product variant ID is required.');
    }

    const supplierName = this.requiredText(
      body.supplierName,
      'Supplier name',
    );

    const quotedAmount = this.positiveAmount(
      body.quotedAmount,
      'Quoted amount',
    );

    const currencyCode = this.requiredText(
      body.currencyCode,
      'Currency code',
      3,
    ).toUpperCase();

    if (!/^[A-Z]{3}$/.test(currencyCode)) {
      throw new BadRequestException(
        'Currency code must contain 3 letters, for example USD or AED.',
      );
    }

    const usdEquivalent = this.positiveAmount(
      body.usdEquivalent,
      'USD equivalent',
    );

    const quoteDate =
      body.quoteDate === undefined || body.quoteDate === ''
        ? new Date().toISOString().slice(0, 10)
        : this.requiredText(body.quoteDate, 'Quote date', 10);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(quoteDate)) {
      throw new BadRequestException('Quote date must use YYYY-MM-DD format.');
    }

    const validUntil =
      body.validUntil === undefined || body.validUntil === ''
        ? null
        : this.requiredText(body.validUntil, 'Valid until', 10);

    if (validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) {
      throw new BadRequestException('Valid until must use YYYY-MM-DD format.');
    }

    if (validUntil && validUntil < quoteDate) {
      throw new BadRequestException(
        'Valid until cannot be earlier than the quote date.',
      );
    }

    const sourceReference =
      body.sourceReference === undefined || body.sourceReference === ''
        ? null
        : this.requiredText(body.sourceReference, 'Source reference', 500);

    const sourceUrl =
      body.sourceUrl === undefined || body.sourceUrl === ''
        ? null
        : this.requiredText(body.sourceUrl, 'Source URL', 2000);

    if (sourceUrl) {
      try {
        const parsed = new URL(sourceUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          throw new Error('Invalid protocol');
        }
      } catch {
        throw new BadRequestException(
          'Source URL must be a valid HTTP or HTTPS URL.',
        );
      }
    }

    const notes =
      body.notes === undefined || body.notes === ''
        ? null
        : this.requiredText(body.notes, 'Notes', 5000);

    const variant = await this.databaseService.db
      .select({
        id: productVariants.id,
        sku: productVariants.sku,
        name: productVariants.name,
      })
      .from(productVariants)
      .where(eq(productVariants.id, variantId))
      .limit(1);

    if (!variant.length) {
      throw new BadRequestException('Product variant was not found.');
    }

    return this.databaseService.db.transaction(async (tx) => {
      const [quote] = await tx
        .insert(supplierCostQuotes)
        .values({
          productVariantId: variantId,
          supplierName,
          quotedAmount,
          currencyCode,
          usdEquivalent,
          quoteDate,
          validUntil,
          sourceReference,
          sourceUrl,
          notes,
          recordedBy: adminUserId,
        })
        .returning();

      await tx.insert(adminAuditLogs).values({
        actorUserId: adminUserId,
        action: 'supplier_cost.quote_created',
        targetType: 'supplier_cost_quote',
        targetId: quote.id,
        afterData: {
          productVariantId: variantId,
          sku: variant[0].sku,
          supplierName,
          quotedAmount,
          currencyCode,
          usdEquivalent,
          quoteDate,
          validUntil,
          sourceReference,
        },
      });

      return {
        message: 'Supplier quote recorded successfully.',
        quote,
      };
    });
  }
}
