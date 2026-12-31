import { Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import {
  customerOrderItems,
  customerOrderStockAllocations,
  customerOrderPayments,
  customerOrders,
  resellerEntitlementLots,
} from '../db/schema.js';

type CustomerOrderRecord = typeof customerOrders.$inferSelect;

@Injectable()
export class CustomerOrderQueriesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly permissions: PermissionsService,
  ) {}

  async listCustomerOrders(customerUserId: string) {
    const orders = await this.database.db
      .select()
      .from(customerOrders)
      .where(eq(customerOrders.customerUserId, customerUserId))
      .orderBy(desc(customerOrders.createdAt))
      .limit(100);

    return Promise.all(orders.map((order) => this.addOrderDetails(order)));
  }

  async listResellerOrders(resellerUserId: string) {
    const orders = await this.database.db
      .select()
      .from(customerOrders)
      .where(eq(customerOrders.resellerUserId, resellerUserId))
      .orderBy(desc(customerOrders.createdAt))
      .limit(100);

    return Promise.all(orders.map((order) => this.addOrderDetails(order)));
  }

  async listAdminOrders(adminUserId: string) {
    await this.permissions.requirePermission(
      adminUserId,
      'customer_order.payment.review',
    );

    const orders = await this.database.db
      .select()
      .from(customerOrders)
      .orderBy(desc(customerOrders.createdAt))
      .limit(100);

    return Promise.all(orders.map((order) => this.addOrderDetails(order)));
  }

  private async addOrderDetails(order: CustomerOrderRecord) {
    const items = await this.database.db
      .select({
        id: customerOrderItems.id,
        productName: customerOrderItems.productNameSnapshot,
        variantName: customerOrderItems.variantNameSnapshot,
        sku: customerOrderItems.skuSnapshot,
        destinationCountry: customerOrderItems.destinationCountryNameSnapshot,
        quantity: customerOrderItems.quantity,
        unitPriceUsdt: customerOrderItems.unitPriceUsdt,
        lineTotalUsdt: customerOrderItems.lineTotalUsdt,
      })
      .from(customerOrderItems)
      .where(eq(customerOrderItems.orderId, order.id));

    const itemsWithCost = await Promise.all(
      items.map(async (item) => {
        if (order.status !== 'completed') {
          return { ...item, costUsdt: null as string | null };
        }

        const allocations = await this.database.db
          .select({
            quantity: customerOrderStockAllocations.quantity,
            unitCostUsdt: resellerEntitlementLots.unitCostUsdt,
          })
          .from(customerOrderStockAllocations)
          .innerJoin(
            resellerEntitlementLots,
            eq(customerOrderStockAllocations.lotId, resellerEntitlementLots.id),
          )
          .where(
            and(
              eq(customerOrderStockAllocations.orderItemId, item.id),
              eq(customerOrderStockAllocations.status, 'consumed'),
            ),
          );

        if (allocations.length === 0) {
          return { ...item, costUsdt: null as string | null };
        }

        const cost = allocations.reduce(
          (total, allocation) =>
            total + allocation.quantity * Number(allocation.unitCostUsdt),
          0,
        );

        return { ...item, costUsdt: cost.toFixed(8) };
      }),
    );
    const [payment] = await this.database.db
      .select({
        paymentMethod: customerOrderPayments.paymentMethod,
        paymentStatus: customerOrderPayments.status,
      })
      .from(customerOrderPayments)
      .where(eq(customerOrderPayments.orderId, order.id))
      .limit(1);

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      subtotalUsdt: order.subtotalUsdt,
      deliveryChargeUsdt: order.deliveryChargeUsdt,
      totalUsdt: order.totalUsdt,
      currency: order.currency,
      delivery: {
        recipientName: order.recipientName,
        recipientPhone: order.recipientPhone,
        countryName: order.deliveryCountryName,
        streetAddress: order.streetAddress,
        addressLine2: order.addressLine2,
        city: order.city,
        stateProvince: order.stateProvince,
        postalCode: order.postalCode,
        deliveryInstructions: order.deliveryInstructions,
      },
      payment: payment
        ? {
            method: payment.paymentMethod,
            status: payment.paymentStatus,
          }
        : null,
      items: itemsWithCost,
      paidAt: order.paidAt,
      dispatchedAt: order.dispatchedAt,
      courierName: order.courierName,
      trackingNumber: order.trackingNumber,
      trackingUrl: order.trackingUrl,
      dispatchNote: order.dispatchNote,
      inTransitAt: order.inTransitAt,
      deliveredAt: order.deliveredAt,
      cancelledAt: order.cancelledAt,
      createdAt: order.createdAt,
    };
  }
}
