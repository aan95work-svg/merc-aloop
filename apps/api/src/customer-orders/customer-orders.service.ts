import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';

import { DatabaseService } from '../db/database.service.js';
import {
  countries,
  customerOrderItems,
  customerOrderPayments,
  customerOrders,
  profiles,
  productVariants,
  products,
  shopProductPrices,
  shops,
} from '../db/schema.js';
import { ResellerEntitlementsService } from '../reseller-entitlements/reseller-entitlements.service.js';
import { CustomerOrderProofsService } from './customer-order-proofs.service.js';

interface CreateCustomerOrderInput {
  shopSlug: string;
  idempotencyKey: string;
  items: Array<{
    productVariantId: string;
    countryId: string;
    quantity: number;
  }>;
  paymentMethod: 'bank_transfer' | 'usdt';
  proofStoragePath: string;
  delivery: {
    recipientName: string;
    recipientPhone: string;
    countryId: string;
    streetAddress: string;
    addressLine2?: string | null;
    city: string;
    stateProvince?: string | null;
    postalCode?: string | null;
    deliveryInstructions?: string | null;
  };
}

const MAX_ITEMS = 30;
const MAX_QUANTITY_PER_ITEM = 999;
const MAX_NUMERIC_UNITS = 10n ** 20n;

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new BadRequestException(`${field} is required.`);
  }

  return value.trim();
}

function optionalText(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new BadRequestException('Invalid optional address field.');
  }

  const result = value.trim();
  return result || null;
}

function toUsdtUnits(value: string): bigint {
  const normalized = value.trim();

  if (!/^\d{1,12}(\.\d{1,8})?$/.test(normalized)) {
    throw new BadRequestException('Invalid product selling price.');
  }

  const [whole, fraction = ''] = normalized.split('.');
  const units =
    BigInt(whole) * 100000000n +
    BigInt(fraction.padEnd(8, '0'));

  if (units <= 0n || units >= MAX_NUMERIC_UNITS) {
    throw new BadRequestException('Product selling price is out of range.');
  }

  return units;
}

function fromUsdtUnits(units: bigint): string {
  const whole = units / 100000000n;
  const fraction = (units % 100000000n)
    .toString()
    .padStart(8, '0');

  return `${whole}.${fraction}`;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  );
}

@Injectable()
export class CustomerOrdersService {
  constructor(
    private readonly database: DatabaseService,
    private readonly entitlements: ResellerEntitlementsService,
    private readonly proofs: CustomerOrderProofsService,
  ) {}

  async createOrder(
    customerUserId: string,
    input: CreateCustomerOrderInput,
  ) {
    const shopSlug = requiredText(input?.shopSlug, 'Shop');
    const idempotencyKey = requiredText(
      input?.idempotencyKey,
      'Idempotency key',
    );

    if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
      throw new BadRequestException(
        'The idempotency key must contain between 8 and 128 characters.',
      );
    }

    const existing = await this.findExistingOrder(
      customerUserId,
      idempotencyKey,
    );

    if (existing) return existing;

    if (
      !Array.isArray(input.items) ||
      input.items.length === 0 ||
      input.items.length > MAX_ITEMS
    ) {
      throw new BadRequestException(
        `An order must contain between 1 and ${MAX_ITEMS} items.`,
      );
    }

    if (
      input.paymentMethod !== 'bank_transfer' &&
      input.paymentMethod !== 'usdt'
    ) {
      throw new BadRequestException('Invalid payment method.');
    }

    const delivery = input.delivery;

    if (!delivery || typeof delivery !== 'object') {
      throw new BadRequestException('Delivery address is required.');
    }

    const recipientName = requiredText(
      delivery.recipientName,
      'Recipient name',
    );
    const recipientPhone = requiredText(
      delivery.recipientPhone,
      'Recipient phone',
    );
    const deliveryCountryId = requiredText(
      delivery.countryId,
      'Delivery country',
    );
    const streetAddress = requiredText(
      delivery.streetAddress,
      'Street address',
    );
    const city = requiredText(delivery.city, 'City');

    if (recipientName.length > 200 || recipientPhone.length > 50) {
      throw new BadRequestException('Recipient details are too long.');
    }

    if (streetAddress.length > 1000 || city.length > 150) {
      throw new BadRequestException('Delivery address is too long.');
    }

    const normalizedItems = input.items.map((item) => {
      const productVariantId = requiredText(
        item?.productVariantId,
        'Product variant',
      );
      const countryId = requiredText(item?.countryId, 'Product country');
      const quantity = item?.quantity;

      if (
        !Number.isSafeInteger(quantity) ||
        quantity <= 0 ||
        quantity > MAX_QUANTITY_PER_ITEM
      ) {
        throw new BadRequestException(
          `Each item quantity must be between 1 and ${MAX_QUANTITY_PER_ITEM}.`,
        );
      }

      return { productVariantId, countryId, quantity };
    });

    const itemKeys = normalizedItems.map(
      (item) => `${item.productVariantId}:${item.countryId}`,
    );

    if (new Set(itemKeys).size !== itemKeys.length) {
      throw new BadRequestException(
        'The same product variant and country cannot appear twice. Combine its quantity.',
      );
    }

    if (
      normalizedItems.some(
        (item) => item.countryId !== deliveryCountryId,
      )
    ) {
      throw new BadRequestException(
        'All products in one order must match the delivery country.',
      );
    }

    const proofStoragePath = requiredText(
      input.proofStoragePath,
      'Payment proof',
    );

    await this.proofs.verifyCustomerProof(
      customerUserId,
      proofStoragePath,
    );

    let order: typeof customerOrders.$inferSelect;

    try {
      const created = await this.database.db.transaction(async (tx) => {
        const [customer] = await tx
          .select({ id: profiles.id })
          .from(profiles)
          .where(
            and(
              eq(profiles.id, customerUserId),
              eq(profiles.status, 'active'),
            ),
          )
          .limit(1);

        if (!customer) {
          throw new NotFoundException('Active customer profile not found.');
        }

        const [shop] = await tx
          .select()
          .from(shops)
          .where(
            and(
              eq(shops.slug, shopSlug),
              eq(shops.status, 'active'),
            ),
          )
          .limit(1);

        if (!shop) {
          throw new NotFoundException('This shop is not available.');
        }

        const [deliveryCountry] = await tx
          .select()
          .from(countries)
          .where(eq(countries.id, deliveryCountryId))
          .limit(1);

        if (!deliveryCountry) {
          throw new BadRequestException('Invalid delivery country.');
        }

        const pricedItems: Array<{
          productId: string;
          productVariantId: string;
          countryId: string;
          productName: string;
          variantName: string;
          sku: string;
          countryName: string;
          quantity: number;
          unitPriceUsdt: string;
          lineTotalUsdt: string;
          lineTotalUnits: bigint;
        }> = [];

        let subtotalUnits = 0n;

        for (const requested of normalizedItems) {
          const [item] = await tx
            .select({
              productId: products.id,
              productVariantId: productVariants.id,
              productName: products.name,
              variantName: productVariants.name,
              sku: productVariants.sku,
              countryId: countries.id,
              countryName: countries.name,
              sellingPriceUsdt: shopProductPrices.sellingPriceUsdt,
            })
            .from(shopProductPrices)
            .innerJoin(
              productVariants,
              eq(shopProductPrices.productVariantId, productVariants.id),
            )
            .innerJoin(
              products,
              eq(productVariants.productId, products.id),
            )
            .innerJoin(
              countries,
              eq(shopProductPrices.countryId, countries.id),
            )
            .where(
              and(
                eq(shopProductPrices.shopId, shop.id),
                eq(shopProductPrices.productVariantId, requested.productVariantId),
                eq(shopProductPrices.countryId, requested.countryId),
                eq(products.status, 'active'),
                eq(productVariants.status, 'active'),
              ),
            )
            .limit(1);

          if (!item) {
            throw new NotFoundException(
              'A selected product is no longer available in this shop.',
            );
          }

          const unitUnits = toUsdtUnits(item.sellingPriceUsdt);
          const lineUnits = unitUnits * BigInt(requested.quantity);

          if (
            lineUnits >= MAX_NUMERIC_UNITS ||
            subtotalUnits + lineUnits >= MAX_NUMERIC_UNITS
          ) {
            throw new BadRequestException('Order total is too large.');
          }

          subtotalUnits += lineUnits;

          pricedItems.push({
            productId: item.productId,
            productVariantId: item.productVariantId,
            countryId: item.countryId,
            productName: item.productName,
            variantName: item.variantName,
            sku: item.sku,
            countryName: item.countryName,
            quantity: requested.quantity,
            unitPriceUsdt: fromUsdtUnits(unitUnits),
            lineTotalUsdt: fromUsdtUnits(lineUnits),
            lineTotalUnits: lineUnits,
          });
        }

        if (subtotalUnits <= 0n) {
          throw new BadRequestException('Order total must be positive.');
        }

        const subtotalUsdt = fromUsdtUnits(subtotalUnits);
        const orderNumber =
          `ML-${Date.now()}-${randomBytes(4).toString('hex').toUpperCase()}`;

        const [newOrder] = await tx
          .insert(customerOrders)
          .values({
            orderNumber,
            shopId: shop.id,
            customerUserId,
            resellerUserId: shop.ownerUserId,
            status: 'pending_payment_review',
            subtotalUsdt,
            deliveryChargeUsdt: '0',
            totalUsdt: subtotalUsdt,
            currency: 'USDT',
            recipientName,
            recipientPhone,
            deliveryCountryId,
            deliveryCountryName: deliveryCountry.name,
            streetAddress,
            addressLine2: optionalText(delivery.addressLine2),
            city,
            stateProvince: optionalText(delivery.stateProvince),
            postalCode: optionalText(delivery.postalCode),
            deliveryInstructions: optionalText(
              delivery.deliveryInstructions,
            ),
            idempotencyKey,
          })
          .returning();

        if (!newOrder) {
          throw new ConflictException('Could not create the customer order.');
        }

                for (const item of pricedItems) {
          await tx.insert(customerOrderItems).values({
            orderId: newOrder.id,
            productId: item.productId,
            productVariantId: item.productVariantId,
            countryId: item.countryId,
            productNameSnapshot: item.productName,
            variantNameSnapshot: item.variantName,
            skuSnapshot: item.sku,
            destinationCountryNameSnapshot: item.countryName,
            quantity: item.quantity,
            unitPriceUsdt: item.unitPriceUsdt,
            lineTotalUsdt: item.lineTotalUsdt,
          });
        }

        // Reserve stock inside this same database transaction.
        await this.entitlements.reserveOrderStockInTransaction(
          tx,
          newOrder.id,
          customerUserId,
        );

        // Create the payment record inside this same transaction.
        await tx.insert(customerOrderPayments).values({
          orderId: newOrder.id,
          paymentMethod: input.paymentMethod,
          status: 'pending',
          proofStoragePath,
        });

        return newOrder;
      });

      order = created;
    } catch (error) {
      if (isUniqueViolation(error)) {
        const duplicate = await this.findExistingOrder(
          customerUserId,
          idempotencyKey,
        );

        if (duplicate) return duplicate;
      }

      throw error;
    }



    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      subtotalUsdt: order.subtotalUsdt,
      deliveryChargeUsdt: order.deliveryChargeUsdt,
      totalUsdt: order.totalUsdt,
      currency: order.currency,
      createdAt: order.createdAt,
    };
  }

  private async findExistingOrder(
    customerUserId: string,
    idempotencyKey: string,
  ) {
    const [existing] = await this.database.db
      .select()
      .from(customerOrders)
      .where(eq(customerOrders.idempotencyKey, idempotencyKey))
      .limit(1);

    if (!existing) return null;

    if (existing.customerUserId !== customerUserId) {
      throw new ConflictException(
        'This idempotency key belongs to another customer.',
      );
    }

    const [payment] = await this.database.db
      .select({ id: customerOrderPayments.id })
      .from(customerOrderPayments)
      .where(eq(customerOrderPayments.orderId, existing.id))
      .limit(1);

    if (!payment) {
      throw new ConflictException(
        'This order is still being processed. Please try again shortly.',
      );
    }

    return {
      id: existing.id,
      orderNumber: existing.orderNumber,
      status: existing.status,
      subtotalUsdt: existing.subtotalUsdt,
      deliveryChargeUsdt: existing.deliveryChargeUsdt,
      totalUsdt: existing.totalUsdt,
      currency: existing.currency,
      createdAt: existing.createdAt,
    };
  }
}
