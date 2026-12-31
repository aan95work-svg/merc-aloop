import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import {
  customerOrderPayments,
  customerOrders,
  financialAccounts,
  walletAccounts,
} from '../db/schema.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import { ResellerEntitlementsService } from '../reseller-entitlements/reseller-entitlements.service.js';

const DEPOSIT_CLEARING_ACCOUNT_CODE = 'DEPOSIT-CLEARING-USDT';
const CUSTOMER_ORDER_HELD_ACCOUNT_CODE = 'CUSTOMER-ORDER-HELD-USDT';

type ReviewDecision = 'approve' | 'reject';

@Injectable()
export class CustomerOrderWorkflowService {
  constructor(
    private readonly database: DatabaseService,
    private readonly ledger: LedgerService,
    private readonly permissions: PermissionsService,
    private readonly entitlements: ResellerEntitlementsService,
  ) {}

  async reviewPayment(
    adminUserId: string,
    orderId: string,
    input: { decision: ReviewDecision; reason?: string },
  ) {
    await this.permissions.requirePermission(
      adminUserId,
      'customer_order.payment.review',
    );

    if (input.decision !== 'approve' && input.decision !== 'reject') {
      throw new BadRequestException('Invalid payment review decision.');
    }

    const reason = input.reason?.trim() || null;

    if (input.decision === 'reject' && !reason) {
      throw new BadRequestException(
        'A reason is required when rejecting a payment.',
      );
    }

    return this.database.db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(customerOrders)
        .where(eq(customerOrders.id, orderId))
        .for('update');

      if (!order) {
        throw new NotFoundException('Customer order not found.');
      }

      const [payment] = await tx
        .select()
        .from(customerOrderPayments)
        .where(eq(customerOrderPayments.orderId, orderId))
        .for('update');

      if (!payment) {
        throw new NotFoundException('Customer order payment not found.');
      }

      if (
        order.status !== 'pending_payment_review' ||
        payment.status !== 'pending'
      ) {
        throw new ConflictException(
          'This order payment has already been reviewed.',
        );
      }

      const now = new Date();

      if (input.decision === 'reject') {
        await this.entitlements.releaseOrderStockInTransaction(
          tx,
          orderId,
          adminUserId,
        );

        await tx
          .update(customerOrderPayments)
          .set({
            status: 'rejected',
            reviewedBy: adminUserId,
            reviewedAt: now,
            reviewReason: reason,
            updatedAt: now,
          })
          .where(eq(customerOrderPayments.id, payment.id));

        const [updatedOrder] = await tx
          .update(customerOrders)
          .set({
            status: 'cancelled',
            reviewedBy: adminUserId,
            reviewedAt: now,
            cancelledAt: now,
            cancellationReason: reason,
            updatedAt: now,
          })
          .where(eq(customerOrders.id, orderId))
          .returning();

        return {
          orderId,
          status: updatedOrder.status,
          paymentStatus: 'rejected',
          stockReleased: true,
        };
      }

      const [clearingAccount] = await tx
        .select()
        .from(financialAccounts)
        .where(eq(financialAccounts.code, DEPOSIT_CLEARING_ACCOUNT_CODE))
        .limit(1);

      if (
        !clearingAccount ||
        !clearingAccount.isActive ||
        clearingAccount.accountType !== 'asset' ||
        clearingAccount.currency !== 'USDT' ||
        !clearingAccount.isSystemAccount
      ) {
        throw new NotFoundException(
          'The active USDT deposit clearing account is not configured correctly.',
        );
      }

      const [heldAccount] = await tx
        .select()
        .from(financialAccounts)
        .where(eq(financialAccounts.code, CUSTOMER_ORDER_HELD_ACCOUNT_CODE))
        .limit(1);

      if (
        !heldAccount ||
        !heldAccount.isActive ||
        heldAccount.accountType !== 'liability' ||
        heldAccount.currency !== 'USDT' ||
        !heldAccount.isSystemAccount
      ) {
        throw new NotFoundException(
          'The customer order held-funds account is not configured correctly.',
        );
      }

      const ledgerResult =
        await this.ledger.createAndPostInTransaction(tx, {
          transactionNumber: `ML-CO-PAY-${order.id}`,
          transactionType: 'sale_settlement',
          idempotencyKey: `customer-order:${order.id}:payment-approved`,
          description: `Verified customer order payment ${order.orderNumber}`,
          referenceType: 'customer_order',
          referenceId: order.id,
          createdBy: adminUserId,
          entries: [
            {
              financialAccountId: clearingAccount.id,
              direction: 'debit',
              amount: order.totalUsdt,
            },
            {
              financialAccountId: heldAccount.id,
              direction: 'credit',
              amount: order.totalUsdt,
            },
          ],
        });

      await tx
        .update(customerOrderPayments)
        .set({
          status: 'verified',
          reviewedBy: adminUserId,
          reviewedAt: now,
          reviewReason: reason,
          ledgerTransactionId: ledgerResult.transaction.id,
          updatedAt: now,
        })
        .where(eq(customerOrderPayments.id, payment.id));

      const [updatedOrder] = await tx
        .update(customerOrders)
        .set({
          status: 'paid',
          paidAt: now,
          reviewedBy: adminUserId,
          reviewedAt: now,
          updatedAt: now,
        })
        .where(eq(customerOrders.id, orderId))
        .returning();

      return {
        orderId,
        status: updatedOrder.status,
        paymentStatus: 'verified',
        ledgerTransactionId: ledgerResult.transaction.id,
      };
    });
  }

  async markDeliveredByAdmin(adminUserId: string, orderId: string) {
    await this.permissions.requirePermission(
      adminUserId,
      'customer_order.payment.review',
    );

    return this.database.db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(customerOrders)
        .where(eq(customerOrders.id, orderId))
        .for('update');

      if (!order) {
        throw new NotFoundException('Customer order not found.');
      }

      if (!['paid', 'dispatched', 'in_transit'].includes(order.status)) {
        throw new ConflictException(
          'Only paid or previously dispatched orders can be marked as delivered.',
        );
      }

      const [updatedOrder] = await tx
        .update(customerOrders)
        .set({
          status: 'delivered',
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(customerOrders.id, orderId),
            eq(customerOrders.status, order.status),
          ),
        )
        .returning();

      if (!updatedOrder) {
        throw new ConflictException('The order status has changed.');
      }

      return {
        orderId: updatedOrder.id,
        orderNumber: updatedOrder.orderNumber,
        status: updatedOrder.status,
        message: 'Order marked as delivered. Awaiting customer confirmation.',
      };
    });
  }
  async confirmDelivery(customerUserId: string, orderId: string) {
    return this.database.db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(customerOrders)
        .where(eq(customerOrders.id, orderId))
        .for('update');

      if (!order) {
        throw new NotFoundException('Customer order not found.');
      }

      if (order.customerUserId !== customerUserId) {
        throw new NotFoundException('Customer order not found.');
      }

      if (order.status !== 'delivered') {
        throw new ConflictException(
          'This order must be marked as delivered by MercaLoop before you can confirm receipt.',
        );
      }

      if (order.settlementLedgerTransactionId) {
        throw new ConflictException(
          'This order has already been financially settled.',
        );
      }

      const [heldAccount] = await tx
        .select()
        .from(financialAccounts)
        .where(eq(financialAccounts.code, CUSTOMER_ORDER_HELD_ACCOUNT_CODE))
        .limit(1);

      if (
        !heldAccount ||
        !heldAccount.isActive ||
        heldAccount.accountType !== 'liability' ||
        heldAccount.currency !== 'USDT' ||
        !heldAccount.isSystemAccount
      ) {
        throw new NotFoundException(
          'The customer order held-funds account is not configured correctly.',
        );
      }

      const [wallet] = await tx
        .select()
        .from(walletAccounts)
        .where(eq(walletAccounts.userId, order.resellerUserId))
        .limit(1);

      if (!wallet || wallet.status !== 'active' || wallet.currency !== 'USDT') {
        throw new ConflictException(
          'The reseller does not have an active USDT wallet.',
        );
      }

      const [walletFinancialAccount] = await tx
        .select()
        .from(financialAccounts)
        .where(eq(financialAccounts.id, wallet.financialAccountId))
        .limit(1);

      if (
        !walletFinancialAccount ||
        !walletFinancialAccount.isActive ||
        walletFinancialAccount.accountType !== 'liability' ||
        walletFinancialAccount.currency !== 'USDT' ||
        walletFinancialAccount.isSystemAccount
      ) {
        throw new ConflictException(
          'The reseller wallet ledger account is not configured correctly.',
        );
      }

      const ledgerResult =
        await this.ledger.createAndPostInTransaction(tx, {
          transactionNumber: `ML-CO-SET-${order.id}`,
          transactionType: 'sale_settlement',
          idempotencyKey: `customer-order:${order.id}:settlement`,
          description: `Reseller payout for completed order ${order.orderNumber}`,
          referenceType: 'customer_order',
          referenceId: order.id,
          createdBy: customerUserId,
          entries: [
            {
              financialAccountId: heldAccount.id,
              direction: 'debit',
              amount: order.totalUsdt,
            },
            {
              financialAccountId: walletFinancialAccount.id,
              direction: 'credit',
              amount: order.totalUsdt,
            },
          ],
        });

      await this.entitlements.consumeOrderStockInTransaction(
        tx,
        orderId,
        customerUserId,
      );

      const now = new Date();

      const [updatedOrder] = await tx
        .update(customerOrders)
        .set({
          status: 'completed',
          deliveredAt: now,
          settlementLedgerTransactionId: ledgerResult.transaction.id,
          updatedAt: now,
        })
        .where(
          and(
            eq(customerOrders.id, orderId),
            eq(customerOrders.status, order.status),
          ),
        )
        .returning();

      if (!updatedOrder) {
        throw new ConflictException('The order status has changed.');
      }

      return {
        orderId,
        orderNumber: updatedOrder.orderNumber,
        status: updatedOrder.status,
        deliveredAt: updatedOrder.deliveredAt,
        resellerPayoutUsdt: order.totalUsdt,
        ledgerTransactionId: ledgerResult.transaction.id,
      };
    });
  }
}
