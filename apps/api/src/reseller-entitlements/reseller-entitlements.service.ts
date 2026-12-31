
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm';

import type { PostgresJsTransaction } from 'drizzle-orm/postgres-js';
import type { ExtractTablesWithRelations } from 'drizzle-orm/relations';
import * as schema from '../db/schema.js';

import { DatabaseService } from '../db/database.service.js';
import {
  adminAuditLogs,
  categories,
  countries,
  financialAccounts,
  ledgerEntries,
  ledgerTransactions,
  productImages,
  productVariantCountryPrices,
  productVariants,
  products,
  resellerEntitlementLots,
  customerOrders,
  customerOrderItems,
  customerOrderStockAllocations,
  resellerEntitlementMovements,
  resellerEntitlementPurchaseItems,
  resellerEntitlementPurchases,
  walletAccounts,
} from '../db/schema.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { WalletService } from '../wallet/wallet.service.js';
export interface CreateEntitlementPurchaseInput {
  idempotencyKey: string;
  items: Array<{
    productVariantId: string;
    countryId: string;
    quantity: number;
  }>;
}

type NormalizedItem = {
  productVariantId: string;
  countryId: string;
  quantity: number;
};

type PricedItem = NormalizedItem & {
  countryPriceId: string;
  unitPriceUsdt: string;
  lineTotalUsdt: string;
};

const REVENUE_ACCOUNT_CODE = 'ENTITLEMENT-SALES-REVENUE-USDT';

function validateUuid(value: string, field: string): string {
  const normalized = String(value ?? '').trim();

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      normalized,
    )
  ) {
    throw new BadRequestException(`${field} must be a valid UUID.`);
  }

  return normalized;
}

function decimalToUnits(value: string): bigint {
  const normalized = String(value).trim();

  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,8})?$/.test(normalized)) {
    throw new BadRequestException('Invalid USDT amount.');
  }

  const [whole, fraction = ''] = normalized.split('.');

  return (
    BigInt(whole) * 100_000_000n +
    BigInt(fraction.padEnd(8, '0'))
  );
}

function unitsToDecimal(value: bigint): string {
  const whole = value / 100_000_000n;
  const fraction = (value % 100_000_000n)
    .toString()
    .padStart(8, '0');

  return `${whole}.${fraction}`;
}

function makePurchaseNumber(): string {
  return `MLP-${Date.now()}-${randomUUID()
    .slice(0, 8)
    .toUpperCase()}`;
}

function normalizeItems(
  items: CreateEntitlementPurchaseInput['items'],
): NormalizedItem[] {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    throw new BadRequestException(
      'A purchase must contain between 1 and 50 items.',
    );
  }

  const normalized = items.map((item) => {
    if (
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 1_000_000
    ) {
      throw new BadRequestException(
        'Every item quantity must be a positive integer.',
      );
    }

    return {
      productVariantId: validateUuid(
        item.productVariantId,
        'productVariantId',
      ),
      countryId: validateUuid(item.countryId, 'countryId'),
      quantity: item.quantity,
    };
  });

  const keys = normalized.map(
    (item) => `${item.productVariantId}:${item.countryId}`,
  );

  if (new Set(keys).size !== keys.length) {
    throw new BadRequestException(
      'A product variant and country combination can only appear once per purchase.',
    );
  }

  return normalized.sort((a, b) =>
    `${a.productVariantId}:${a.countryId}`.localeCompare(
      `${b.productVariantId}:${b.countryId}`,
    ),
  );
}

function assertSameItems(
  existing: Array<{
    productVariantId: string;
    countryId: string;
    quantity: number;
  }>,
  requested: NormalizedItem[],
): void {
  const existingNormalized = existing
    .map((item) => ({
      productVariantId: item.productVariantId,
      countryId: item.countryId,
      quantity: item.quantity,
    }))
    .sort((a, b) =>
      `${a.productVariantId}:${a.countryId}`.localeCompare(
        `${b.productVariantId}:${b.countryId}`,
      ),
    );

  if (JSON.stringify(existingNormalized) !== JSON.stringify(requested)) {
    throw new ConflictException(
      'This idempotency key was already used for a different purchase. Use a new key.',
    );
  }
}

@Injectable()
export class ResellerEntitlementsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly ledgerService: LedgerService,
    private readonly walletService: WalletService,
  ) {}

  async getPurchaseCatalogue(resellerUserId: string) {
    await this.walletService.getOrCreateWallet(resellerUserId);

    const db = this.database.db;
    const now = new Date();

    const priceRows = await db
      .select({
        productId: products.id,
        productName: products.name,
        productSlug: products.slug,
        productDescription: products.shortDescription,
        categoryName: categories.name,
        productVariantId: productVariants.id,
        variantName: productVariants.name,
        sku: productVariants.sku,
        attributes: productVariants.attributes,
        countryId: countries.id,
        countryName: countries.name,
        countryCode: countries.iso2Code,
        unitPriceUsdt: productVariantCountryPrices.priceUsdt,
        effectiveFrom: productVariantCountryPrices.effectiveFrom,
      })
      .from(productVariantCountryPrices)
      .innerJoin(productVariants, eq(productVariantCountryPrices.productVariantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(countries, eq(productVariantCountryPrices.countryId, countries.id))
      .where(
        and(
          eq(productVariants.status, 'active'),
          eq(products.status, 'active'),
          eq(categories.status, 'active'),
          lte(productVariantCountryPrices.effectiveFrom, now),
          or(
            isNull(productVariantCountryPrices.effectiveUntil),
            gt(productVariantCountryPrices.effectiveUntil, now),
          ),
        ),
      )
      .orderBy(
        asc(products.name),
        asc(productVariants.sortOrder),
        desc(productVariantCountryPrices.effectiveFrom),
      );

    const latestPrices = new Map<string, (typeof priceRows)[number]>();

    for (const row of priceRows) {
      const key = `${row.productVariantId}:${row.countryId}`;
      if (!latestPrices.has(key)) latestPrices.set(key, row);
    }

    const selectedRows = Array.from(latestPrices.values());
    const productIds = [...new Set(selectedRows.map((row) => row.productId))];

    const imageRows = productIds.length
      ? await db
          .select({
            productId: productImages.productId,
            variantId: productImages.variantId,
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
          .orderBy(asc(productImages.sortOrder))
      : [];

    const imagesByProduct = new Map<string, typeof imageRows>();

    for (const image of imageRows) {
      const current = imagesByProduct.get(image.productId) ?? [];
      current.push(image);
      imagesByProduct.set(image.productId, current);
    }

    return {
      products: selectedRows.map((row) => {
        const images = imagesByProduct.get(row.productId) ?? [];
        const image =
          images.find((item) => item.variantId === row.productVariantId) ??
          images.find((item) => item.variantId === null) ??
          null;

        return {
          productId: row.productId,
          productName: row.productName,
          productSlug: row.productSlug,
          productDescription: row.productDescription,
          categoryName: row.categoryName,
          productVariantId: row.productVariantId,
          variantName: row.variantName,
          sku: row.sku,
          attributes: row.attributes,
          countryId: row.countryId,
          countryName: row.countryName,
          countryCode: row.countryCode,
          unitPriceUsdt: String(row.unitPriceUsdt),
          imageUrl: image?.imageUrl ?? null,
          imageAltText: image?.altText ?? null,
        };
      }),
    };
  }
  async createPurchase(
    resellerUserId: string,
    input: CreateEntitlementPurchaseInput,
  ) {
    const idempotencyKey = String(input.idempotencyKey ?? '').trim();

    if (
      idempotencyKey.length < 8 ||
      idempotencyKey.length > 128
    ) {
      throw new BadRequestException(
        'idempotencyKey must contain between 8 and 128 characters.',
      );
    }

    const requestedItems = normalizeItems(input.items);

    // Ensures the user is an approved reseller and has a wallet.
    await this.walletService.getOrCreateWallet(resellerUserId);

    return this.database.db.transaction(async (tx) => {
      // Fast idempotency check before locking the wallet.
      const [existingPurchase] = await tx
        .select()
        .from(resellerEntitlementPurchases)
        .where(
          and(
            eq(
              resellerEntitlementPurchases.resellerUserId,
              resellerUserId,
            ),
            eq(
              resellerEntitlementPurchases.idempotencyKey,
              idempotencyKey,
            ),
          ),
        )
        .limit(1);

      if (existingPurchase) {
        const existingItems = await tx
          .select({
            productVariantId:
              resellerEntitlementPurchaseItems.productVariantId,
            countryId: resellerEntitlementPurchaseItems.countryId,
            quantity: resellerEntitlementPurchaseItems.quantity,
          })
          .from(resellerEntitlementPurchaseItems)
          .where(
            eq(
              resellerEntitlementPurchaseItems.purchaseId,
              existingPurchase.id,
            ),
          );

        assertSameItems(existingItems, requestedItems);

        return {
          purchase: existingPurchase,
          items: existingItems,
          idempotentReplay: true,
        };
      }

      // Lock the wallet so simultaneous purchases cannot overspend.
      const [wallet] = await tx
        .select({
          wallet: walletAccounts,
          financialAccount: financialAccounts,
        })
        .from(walletAccounts)
        .innerJoin(
          financialAccounts,
          eq(
            walletAccounts.financialAccountId,
            financialAccounts.id,
          ),
        )
        .where(eq(walletAccounts.userId, resellerUserId))
        .for('update')
        .limit(1);

      if (!wallet) {
        throw new NotFoundException('Reseller wallet was not found.');
      }

      if (
        wallet.wallet.status !== 'active' ||
        wallet.wallet.currency !== 'USDT' ||
        !wallet.financialAccount.isActive
      ) {
        throw new BadRequestException(
          'Your USDT wallet is not active.',
        );
      }

      // Repeat idempotency check after obtaining the wallet lock.
      const [concurrentPurchase] = await tx
        .select()
        .from(resellerEntitlementPurchases)
        .where(
          and(
            eq(
              resellerEntitlementPurchases.resellerUserId,
              resellerUserId,
            ),
            eq(
              resellerEntitlementPurchases.idempotencyKey,
              idempotencyKey,
            ),
          ),
        )
        .limit(1);

      if (concurrentPurchase) {
        const existingItems = await tx
          .select({
            productVariantId:
              resellerEntitlementPurchaseItems.productVariantId,
            countryId: resellerEntitlementPurchaseItems.countryId,
            quantity: resellerEntitlementPurchaseItems.quantity,
          })
          .from(resellerEntitlementPurchaseItems)
          .where(
            eq(
              resellerEntitlementPurchaseItems.purchaseId,
              concurrentPurchase.id,
            ),
          );

        assertSameItems(existingItems, requestedItems);

        return {
          purchase: concurrentPurchase,
          items: existingItems,
          idempotentReplay: true,
        };
      }

      const capturedAt = new Date();
      const pricedItems: PricedItem[] = [];

      let totalUnits = 0n;

      // Resolve the currently effective country-specific price
      // and snapshot it into the purchase item.
      for (const item of requestedItems) {
        const [price] = await tx
          .select({
            priceId: productVariantCountryPrices.id,
            priceUsdt: productVariantCountryPrices.priceUsdt,
          })
          .from(productVariantCountryPrices)
          .innerJoin(
            productVariants,
            eq(
              productVariantCountryPrices.productVariantId,
              productVariants.id,
            ),
          )
          .innerJoin(
            products,
            eq(productVariants.productId, products.id),
          )
          .innerJoin(
            countries,
            eq(
              productVariantCountryPrices.countryId,
              countries.id,
            ),
          )
          .where(
            and(
              eq(
                productVariantCountryPrices.productVariantId,
                item.productVariantId,
              ),
              eq(
                productVariantCountryPrices.countryId,
                item.countryId,
              ),
              eq(productVariants.status, 'active'),
              eq(products.status, 'active'),
              lte(
                productVariantCountryPrices.effectiveFrom,
                capturedAt,
              ),
              or(
                isNull(
                  productVariantCountryPrices.effectiveUntil,
                ),
                gt(
                  productVariantCountryPrices.effectiveUntil,
                  capturedAt,
                ),
              ),
            ),
          )
          .orderBy(
            desc(productVariantCountryPrices.effectiveFrom),
          )
          .limit(1);

        if (!price) {
          throw new BadRequestException(
            'One or more selected products are inactive or do not have an active price for the selected country.',
          );
        }

        const unitUnits = decimalToUnits(String(price.priceUsdt));

        if (unitUnits <= 0n) {
          throw new BadRequestException(
            'The configured product price is invalid.',
          );
        }

        const lineUnits = unitUnits * BigInt(item.quantity);
        totalUnits += lineUnits;

        const unitPriceUsdt = unitsToDecimal(unitUnits);
        const lineTotalUsdt = unitsToDecimal(lineUnits);

        // Numeric(20,8) allows at most 12 digits before the decimal.
        if (!/^(?:0|[1-9]\d{0,11})\.\d{8}$/.test(lineTotalUsdt)) {
          throw new BadRequestException(
            'The purchase amount exceeds the supported USDT limit.',
          );
        }

        pricedItems.push({
          ...item,
          countryPriceId: price.priceId,
          unitPriceUsdt,
          lineTotalUsdt,
        });
      }

      if (
        totalUnits <= 0n ||
        !/^(?:0|[1-9]\d{0,11})\.\d{8}$/.test(
          unitsToDecimal(totalUnits),
        )
      ) {
        throw new BadRequestException(
          'The total purchase amount is invalid or exceeds the supported limit.',
        );
      }

      const totalAmountUsdt = unitsToDecimal(totalUnits);

      // Calculate available balance using posted ledger entries only.
      const [balanceResult] = await tx
        .select({
          balance: sql<string>`
            coalesce(
              sum(
                case
                  when ${ledgerEntries.direction} = 'credit'
                    then ${ledgerEntries.amount}
                  else -${ledgerEntries.amount}
                end
              ),
              0
            )::text
          `,
        })
        .from(ledgerEntries)
        .innerJoin(
          ledgerTransactions,
          eq(
            ledgerEntries.transactionId,
            ledgerTransactions.id,
          ),
        )
        .where(
          and(
            eq(
              ledgerEntries.financialAccountId,
              wallet.wallet.financialAccountId,
            ),
            eq(ledgerTransactions.status, 'posted'),
          ),
        );

      const availableUnits = decimalToUnits(
        String(balanceResult?.balance ?? '0'),
      );

      if (availableUnits < totalUnits) {
        throw new BadRequestException(
          `Insufficient USDT balance. Required: ${totalAmountUsdt} USDT.`,
        );
      }

      // Find the dedicated entitlement sales revenue account.
      const [revenueAccount] = await tx
        .select()
        .from(financialAccounts)
        .where(
          and(
            eq(financialAccounts.code, REVENUE_ACCOUNT_CODE),
            eq(financialAccounts.accountType, 'revenue'),
            eq(financialAccounts.currency, 'USDT'),
            eq(financialAccounts.isSystemAccount, true),
            eq(financialAccounts.isActive, true),
          ),
        )
        .limit(1);

      if (!revenueAccount) {
        throw new NotFoundException(
          'The entitlement sales revenue account is not configured or active.',
        );
      }

      // Create the purchase in pending_payment state first.
      const [purchase] = await tx
        .insert(resellerEntitlementPurchases)
        .values({
          resellerUserId,
          purchaseNumber: makePurchaseNumber(),
          status: 'pending_payment',
          idempotencyKey,
          totalAmountUsdt,
        })
        .returning();

      if (!purchase) {
        throw new ConflictException(
          'Unable to create the entitlement purchase.',
        );
      }

      const insertedItems = [];

      for (const item of pricedItems) {
        const [inserted] = await tx
          .insert(resellerEntitlementPurchaseItems)
          .values({
            purchaseId: purchase.id,
            productVariantId: item.productVariantId,
            countryId: item.countryId,
            countryPriceId: item.countryPriceId,
            quantity: item.quantity,
            unitPriceUsdt: item.unitPriceUsdt,
            lineTotalUsdt: item.lineTotalUsdt,
          })
          .returning();

        if (!inserted) {
          throw new ConflictException(
            'Unable to save a purchase item.',
          );
        }

        insertedItems.push(inserted);
      }

      // Double-entry accounting:
      // Debit wallet liability; credit entitlement sales revenue.
      await this.ledgerService.createAndPostInTransaction(tx, {
        transactionNumber: makePurchaseNumber(),
        transactionType: 'entitlement_purchase',
        idempotencyKey: `entitlement-purchase:${purchase.id}:payment`,
        description: `Entitlement purchase ${purchase.purchaseNumber}`,
        referenceType: 'reseller_entitlement_purchase',
        referenceId: purchase.id,
        createdBy: resellerUserId,
        entries: [
          {
            financialAccountId:
              wallet.wallet.financialAccountId,
            direction: 'debit',
            amount: totalAmountUsdt,
          },
          {
            financialAccountId: revenueAccount.id,
            direction: 'credit',
            amount: totalAmountUsdt,
          },
        ],
      });

      // The lot-creation database trigger requires completed status.
      const completedAt = new Date();

      const [completedPurchase] = await tx
        .update(resellerEntitlementPurchases)
        .set({
          status: 'completed',
          completedAt,
        })
        .where(
          eq(resellerEntitlementPurchases.id, purchase.id),
        )
        .returning();

      if (!completedPurchase) {
        throw new ConflictException(
          'Unable to complete the entitlement purchase.',
        );
      }

      const createdLots = [];

      for (const item of insertedItems) {
        // New lots must start with all purchased units available.
        const [lot] = await tx
          .insert(resellerEntitlementLots)
          .values({
            purchaseItemId: item.id,
            resellerUserId,
            productVariantId: item.productVariantId,
            countryId: item.countryId,
            purchasedQuantity: item.quantity,
            availableQuantity: item.quantity,
            reservedQuantity: 0,
            consumedQuantity: 0,
            adjustedQuantity: 0,
            unitCostUsdt: item.unitPriceUsdt,
          })
          .returning();

        if (!lot) {
          throw new ConflictException(
            'Unable to create an entitlement lot.',
          );
        }

        createdLots.push(lot);

        await tx.insert(resellerEntitlementMovements).values({
          lotId: lot.id,
          movementType: 'purchase',
          quantity: item.quantity,
          idempotencyKey: `entitlement-purchase:${purchase.id}:item:${item.id}:movement`,
          referenceType: 'reseller_entitlement_purchase',
          referenceId: purchase.id,
          actorUserId: resellerUserId,
          reason: 'Entitlement quantity purchased and added to reseller inventory.',
        });
      }

      await tx.insert(adminAuditLogs).values({
        actorUserId: resellerUserId,
        action: 'reseller_entitlement.purchase_completed',
        targetType: 'reseller_entitlement_purchase',
        targetId: purchase.id,
        afterData: {
          purchaseNumber: purchase.purchaseNumber,
          status: 'completed',
          totalAmountUsdt,
          itemCount: insertedItems.length,
          lotIds: createdLots.map((lot) => lot.id),
        },
        reason: 'Reseller purchased entitlement inventory using wallet balance.',
      });

      return {
        purchase: completedPurchase,
        items: insertedItems,
        lots: createdLots,
        idempotentReplay: false,
      };
    });
  }

  async getMyPurchases(resellerUserId: string) {
    const purchases = await this.database.db
      .select()
      .from(resellerEntitlementPurchases)
      .where(
        eq(
          resellerEntitlementPurchases.resellerUserId,
          resellerUserId,
        ),
      )
      .orderBy(desc(resellerEntitlementPurchases.createdAt));

    if (purchases.length === 0) {
      return [];
    }

    const purchaseIds = purchases.map((purchase) => purchase.id);

    const items = await this.database.db
      .select()
      .from(resellerEntitlementPurchaseItems)
      .where(
        inArray(
          resellerEntitlementPurchaseItems.purchaseId,
          purchaseIds,
        ),
      );

    return purchases.map((purchase) => ({
      ...purchase,
      items: items.filter(
        (item) => item.purchaseId === purchase.id,
      ),
    }));
  }

    async reserveOrderStock(
    orderId: string,
    actorUserId: string | null = null,
  ) {
    return this.database.db.transaction(async (tx) =>
      this.reserveOrderStockInTransaction(tx, orderId, actorUserId),
    );
  }

  async reserveOrderStockInTransaction(
    tx: PostgresJsTransaction<
      typeof schema,
      ExtractTablesWithRelations<typeof schema>
    >,
    orderId: string,
    actorUserId: string | null = null,
  ) {
    const [order] = await tx
      .select()
      .from(customerOrders)
      .where(eq(customerOrders.id, orderId))
      .for('update');

    if (!order) {
      throw new NotFoundException('Customer order not found.');
    }

    const items = await tx
      .select()
      .from(customerOrderItems)
      .where(eq(customerOrderItems.orderId, orderId));

    if (items.length === 0) {
      throw new BadRequestException('The order has no items.');
    }

    const itemIds = items.map((item) => item.id);

    const existingAllocations = await tx
      .select()
      .from(customerOrderStockAllocations)
      .where(inArray(customerOrderStockAllocations.orderItemId, itemIds));

    if (existingAllocations.length > 0) {
      for (const item of items) {
        const allocations = existingAllocations.filter(
          (allocation) => allocation.orderItemId === item.id,
        );

        const allocatedQuantity = allocations.reduce(
          (total, allocation) => total + allocation.quantity,
          0,
        );

        if (
          allocatedQuantity !== item.quantity ||
          allocations.some((allocation) => allocation.status !== 'reserved')
        ) {
          throw new ConflictException(
            'This order already has a different stock allocation.',
          );
        }
      }

      return { orderId, reserved: true, alreadyReserved: true };
    }

    for (const item of items) {
      let remaining = item.quantity;

      const lots = await tx
        .select()
        .from(resellerEntitlementLots)
        .where(
          and(
            eq(resellerEntitlementLots.resellerUserId, order.resellerUserId),
            eq(
              resellerEntitlementLots.productVariantId,
              item.productVariantId,
            ),
            eq(resellerEntitlementLots.countryId, item.countryId),
            gt(resellerEntitlementLots.availableQuantity, 0),
          ),
        )
        .orderBy(asc(resellerEntitlementLots.createdAt))
        .for('update');

      for (const lot of lots) {
        if (remaining <= 0) break;

        const quantity = Math.min(lot.availableQuantity, remaining);

        const [allocation] = await tx
          .insert(customerOrderStockAllocations)
          .values({
            orderItemId: item.id,
            lotId: lot.id,
            quantity,
            status: 'reserved',
          })
          .returning();

        const [movement] = await tx
          .insert(resellerEntitlementMovements)
          .values({
            lotId: lot.id,
            movementType: 'reserve',
            quantity,
            idempotencyKey: `customer-order:${orderId}:${item.id}:reserve:${lot.id}`,
            referenceType: 'customer_order',
            referenceId: orderId,
            actorUserId,
            reason: 'Stock reserved for customer order.',
          })
          .returning();

        await tx
          .update(resellerEntitlementLots)
          .set({
            availableQuantity: lot.availableQuantity - quantity,
            reservedQuantity: lot.reservedQuantity + quantity,
            updatedAt: new Date(),
          })
          .where(eq(resellerEntitlementLots.id, lot.id));

        await tx
          .update(customerOrderStockAllocations)
          .set({
            reserveMovementId: movement.id,
            updatedAt: new Date(),
          })
          .where(eq(customerOrderStockAllocations.id, allocation.id));

        remaining -= quantity;
      }

      if (remaining > 0) {
        throw new ConflictException(
          `Insufficient available stock for ${item.productNameSnapshot}.`,
        );
      }
    }

    return { orderId, reserved: true, alreadyReserved: false };
  }

    async releaseOrderStock(orderId: string, actorUserId: string | null = null) {
    return this.database.db.transaction((tx) =>
      this.releaseOrderStockInTransaction(tx, orderId, actorUserId),
    );
  }

  async consumeOrderStock(orderId: string, actorUserId: string | null = null) {
    return this.database.db.transaction((tx) =>
      this.consumeOrderStockInTransaction(tx, orderId, actorUserId),
    );
  }

  async releaseOrderStockInTransaction(
    tx: PostgresJsTransaction<
      typeof schema,
      ExtractTablesWithRelations<typeof schema>
    >,
    orderId: string,
    actorUserId: string | null = null,
  ) {
    return this.transitionOrderStockInTransaction(
      tx,
      orderId,
      'release',
      actorUserId,
    );
  }

  async consumeOrderStockInTransaction(
    tx: PostgresJsTransaction<
      typeof schema,
      ExtractTablesWithRelations<typeof schema>
    >,
    orderId: string,
    actorUserId: string | null = null,
  ) {
    return this.transitionOrderStockInTransaction(
      tx,
      orderId,
      'consume',
      actorUserId,
    );
  }

  private async transitionOrderStockInTransaction(
    tx: PostgresJsTransaction<
      typeof schema,
      ExtractTablesWithRelations<typeof schema>
    >,
    orderId: string,
    action: 'release' | 'consume',
    actorUserId: string | null,
  ) {
    const [order] = await tx
      .select()
      .from(customerOrders)
      .where(eq(customerOrders.id, orderId))
      .for('update');

    if (!order) {
      throw new NotFoundException('Customer order not found.');
    }

    const allocations = await tx
      .select({
        allocation: customerOrderStockAllocations,
        item: customerOrderItems,
      })
      .from(customerOrderStockAllocations)
      .innerJoin(
        customerOrderItems,
        eq(
          customerOrderStockAllocations.orderItemId,
          customerOrderItems.id,
        ),
      )
      .where(eq(customerOrderItems.orderId, orderId))
      .for('update');

    if (allocations.length === 0) {
      throw new ConflictException('No reserved stock exists for this order.');
    }

    const targetStatus = action === 'release' ? 'released' : 'consumed';

    for (const entry of allocations) {
      const allocation = entry.allocation;

      if (allocation.status === targetStatus) {
        continue;
      }

      if (allocation.status !== 'reserved') {
        throw new ConflictException(
          'Stock allocation has already been processed differently.',
        );
      }

      const [lot] = await tx
        .select()
        .from(resellerEntitlementLots)
        .where(eq(resellerEntitlementLots.id, allocation.lotId))
        .for('update');

      if (!lot || lot.reservedQuantity < allocation.quantity) {
        throw new ConflictException('Reserved stock quantity is inconsistent.');
      }

      const movementType = action === 'release' ? 'release' : 'consume';

      const [movement] = await tx
        .insert(resellerEntitlementMovements)
        .values({
          lotId: lot.id,
          movementType,
          quantity: allocation.quantity,
          idempotencyKey:
            `customer-order:${orderId}:${allocation.orderItemId}:${action}:${lot.id}`,
          referenceType: 'customer_order',
          referenceId: orderId,
          actorUserId,
          reason:
            action === 'release'
              ? 'Reserved stock released after order cancellation.'
              : 'Reserved stock consumed after customer order completion.',
        })
        .returning();

      await tx
        .update(resellerEntitlementLots)
        .set({
          availableQuantity:
            action === 'release'
              ? lot.availableQuantity + allocation.quantity
              : lot.availableQuantity,
          reservedQuantity: lot.reservedQuantity - allocation.quantity,
          consumedQuantity:
            action === 'consume'
              ? lot.consumedQuantity + allocation.quantity
              : lot.consumedQuantity,
          updatedAt: new Date(),
        })
        .where(eq(resellerEntitlementLots.id, lot.id));

      await tx
        .update(customerOrderStockAllocations)
        .set({
          status: targetStatus,
          releaseMovementId: action === 'release' ? movement.id : null,
          consumeMovementId: action === 'consume' ? movement.id : null,
          updatedAt: new Date(),
        })
        .where(eq(customerOrderStockAllocations.id, allocation.id));
    }

    return {
      orderId,
      action,
      processed: true,
    };
  }
}
