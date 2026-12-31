
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import {
  adminAuditLogs,
  financialAccounts,
  ledgerEntries,
  ledgerTransactions,
  walletAccounts,
  walletWithdrawalRequests,
} from '../db/schema.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import { WalletService } from '../wallet/wallet.service.js';

export interface CreateCryptoWithdrawalInput {
  amountUsdt: string | number;
  idempotencyKey: string;
  cryptoNetwork: 'TRC20' | 'BEP20';
  destinationWalletAddress: string;
}

export interface CreateBankWithdrawalInput {
  amountUsdt: string | number;
  idempotencyKey: string;
  bankCountryId: string;
  beneficiaryName: string;
  bankName: string;
  bankAccountNumber?: string;
  bankIban?: string;
  bankSwiftBic?: string;
  bankAddress?: string;
  bankAdditionalDetails?: string;
}

export interface ReviewWalletWithdrawalInput {
  status: 'under_review' | 'approved' | 'processing' | 'on_hold' | 'rejected';
  reason?: string;
}

export interface ConfirmWalletWithdrawalPaymentInput {
  payoutTransactionHash?: string;
  payoutReference?: string;
  payoutLocalAmount?: string | number;
  payoutLocalCurrency?: string;
  payoutExchangeRate?: string | number;
  payoutProofStoragePath?: string;
}

type WithdrawalDetails = {
  withdrawalMethod: 'crypto' | 'bank_transfer';
  cryptoNetwork: string | null;
  destinationWalletAddress: string | null;
  bankCountryId: string | null;
  beneficiaryName: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankIban: string | null;
  bankSwiftBic: string | null;
  bankAddress: string | null;
  bankAdditionalDetails: string | null;
};

type ExistingWithdrawalRequest =
  typeof walletWithdrawalRequests.$inferSelect;

const REVIEW_PERMISSION = 'wallet_withdrawal.review';
const PAY_PERMISSION = 'wallet_withdrawal.pay';

const RESERVE_ACCOUNT_CODE = 'WITHDRAWAL-RESERVE-USDT';
const PAYOUT_CLEARING_ACCOUNT_CODE = 'WITHDRAWAL-PAYOUT-CLEARING-USDT';

const WITHDRAWAL_STATUSES = [
  'pending',
  'under_review',
  'approved',
  'processing',
  'on_hold',
  'completed',
  'rejected',
] as const;

function clean(value?: string | null): string | null {
  const result = value?.trim();
  return result ? result : null;
}

function validateDecimal(
  value: string | number,
  fieldName: string,
  scale = 8,
): string {
  const normalized = String(value).trim();

  const expression = new RegExp(
    `^(?:0|[1-9]\\d{0,11})(?:\\.\\d{1,${scale}})?$`,
  );

  if (!expression.test(normalized) || Number(normalized) <= 0) {
    throw new BadRequestException(
      `${fieldName} must be a positive number with up to ${scale} decimal places.`,
    );
  }

  return normalized;
}

function decimalToUnits(value: string, scale = 8): bigint {
  const [whole, fraction = ''] = value.split('.');

  return (
    BigInt(whole) * 10n ** BigInt(scale) +
    BigInt(fraction.padEnd(scale, '0'))
  );
}

function makeRequestNumber(): string {
  return `MWD-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

function makeTransactionNumber(prefix: string): string {
  return `${prefix}-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

/**
 * Checks whether an idempotency retry represents exactly the same
 * withdrawal request as the original submission.
 *
 * Amounts are compared using integer units to avoid floating-point errors.
 */
function assertSameWithdrawalPayload(
  existing: ExistingWithdrawalRequest,
  amount: string,
  details: WithdrawalDetails,
): void {
  const existingAmount = validateDecimal(
    String(existing.amountUsdt),
    'existing amountUsdt',
  );

  const sameAmount =
    decimalToUnits(existingAmount) === decimalToUnits(amount);

  const sameDetails =
    existing.withdrawalMethod === details.withdrawalMethod &&
    existing.cryptoNetwork === details.cryptoNetwork &&
    existing.destinationWalletAddress ===
      details.destinationWalletAddress &&
    existing.bankCountryId === details.bankCountryId &&
    existing.beneficiaryName === details.beneficiaryName &&
    existing.bankName === details.bankName &&
    existing.bankAccountNumber === details.bankAccountNumber &&
    existing.bankIban === details.bankIban &&
    existing.bankSwiftBic === details.bankSwiftBic &&
    existing.bankAddress === details.bankAddress &&
    existing.bankAdditionalDetails === details.bankAdditionalDetails;

  if (!sameAmount || !sameDetails) {
    throw new ConflictException(
      'This idempotency key has already been used for a different withdrawal request. Use a new idempotency key.',
    );
  }
}

@Injectable()
export class WalletWithdrawalsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly ledgerService: LedgerService,
    private readonly permissionsService: PermissionsService,
    private readonly walletService: WalletService,
  ) {}

  async createCryptoWithdrawalRequest(
    userId: string,
    input: CreateCryptoWithdrawalInput,
  ) {
    const amount = validateDecimal(input.amountUsdt, 'amountUsdt');
    const idempotencyKey = clean(input.idempotencyKey);
    const address = clean(input.destinationWalletAddress);

    if (!idempotencyKey) {
      throw new BadRequestException('An idempotency key is required.');
    }

    if (!address) {
      throw new BadRequestException(
        'A destination wallet address is required.',
      );
    }

    if (!['TRC20', 'BEP20'].includes(input.cryptoNetwork)) {
      throw new BadRequestException('Unsupported crypto network.');
    }

    return this.createWithdrawalRequest(userId, amount, idempotencyKey, {
      withdrawalMethod: 'crypto',
      cryptoNetwork: input.cryptoNetwork,
      destinationWalletAddress: address,
      bankCountryId: null,
      beneficiaryName: null,
      bankName: null,
      bankAccountNumber: null,
      bankIban: null,
      bankSwiftBic: null,
      bankAddress: null,
      bankAdditionalDetails: null,
    });
  }

  async createBankWithdrawalRequest(
    userId: string,
    input: CreateBankWithdrawalInput,
  ) {
    const amount = validateDecimal(input.amountUsdt, 'amountUsdt');
    const idempotencyKey = clean(input.idempotencyKey);

    const bankCountryId = clean(input.bankCountryId);
    const beneficiaryName = clean(input.beneficiaryName);
    const bankName = clean(input.bankName);
    const bankAccountNumber = clean(input.bankAccountNumber);
    const bankIban = clean(input.bankIban)?.toUpperCase() ?? null;

    if (!idempotencyKey) {
      throw new BadRequestException('An idempotency key is required.');
    }

    if (!bankCountryId) {
      throw new BadRequestException('A bank country is required.');
    }

    if (!beneficiaryName || !bankName) {
      throw new BadRequestException(
        'Beneficiary name and bank name are required.',
      );
    }

    if (!bankAccountNumber && !bankIban) {
      throw new BadRequestException(
        'Provide either a bank account number or an IBAN.',
      );
    }

    const swift = clean(input.bankSwiftBic)?.toUpperCase() ?? null;

    if (swift && !/^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(swift)) {
      throw new BadRequestException('Invalid SWIFT/BIC format.');
    }

    return this.createWithdrawalRequest(userId, amount, idempotencyKey, {
      withdrawalMethod: 'bank_transfer',
      cryptoNetwork: null,
      destinationWalletAddress: null,
      bankCountryId,
      beneficiaryName,
      bankName,
      bankAccountNumber,
      bankIban,
      bankSwiftBic: swift,
      bankAddress: clean(input.bankAddress),
      bankAdditionalDetails: clean(input.bankAdditionalDetails),
    });
  }

  private async createWithdrawalRequest(
    userId: string,
    amount: string,
    idempotencyKey: string,
    details: WithdrawalDetails,
  ) {
    await this.walletService.getOrCreateWallet(userId);

    return this.database.db.transaction(async (tx) => {
      // First idempotency check: return an existing matching request.
      const existingRows = await tx
        .select()
        .from(walletWithdrawalRequests)
        .where(
          and(
            eq(walletWithdrawalRequests.resellerUserId, userId),
            eq(walletWithdrawalRequests.idempotencyKey, idempotencyKey),
          ),
        )
        .limit(1);

      if (existingRows.length) {
        assertSameWithdrawalPayload(existingRows[0], amount, details);
        return existingRows[0];
      }

      // Serialize withdrawal submissions for this wallet.
      const walletRows = await tx
        .select()
        .from(walletAccounts)
        .where(eq(walletAccounts.userId, userId))
        .for('update')
        .limit(1);

      const wallet = walletRows[0];

      if (!wallet || wallet.status !== 'active') {
        throw new BadRequestException(
          'An active reseller wallet is required.',
        );
      }

      // Second idempotency check: another request may have completed
      // while this transaction was waiting for the wallet lock.
      const concurrentRows = await tx
        .select()
        .from(walletWithdrawalRequests)
        .where(
          and(
            eq(walletWithdrawalRequests.resellerUserId, userId),
            eq(walletWithdrawalRequests.idempotencyKey, idempotencyKey),
          ),
        )
        .limit(1);

      if (concurrentRows.length) {
        assertSameWithdrawalPayload(concurrentRows[0], amount, details);
        return concurrentRows[0];
      }

      const balanceRows = await tx
        .select({
          balance: sql<string>`
            COALESCE(
              SUM(
                CASE
                  WHEN ${ledgerEntries.direction} = 'credit'
                  THEN ${ledgerEntries.amount}
                  ELSE -${ledgerEntries.amount}
                END
              ),
              0
            )::text
          `,
        })
        .from(ledgerEntries)
        .innerJoin(
          ledgerTransactions,
          eq(ledgerEntries.transactionId, ledgerTransactions.id),
        )
        .where(
          and(
            eq(ledgerEntries.financialAccountId, wallet.financialAccountId),
            eq(ledgerTransactions.status, 'posted'),
          ),
        );

      const availableBalance = String(balanceRows[0]?.balance ?? '0');

      if (
        decimalToUnits(availableBalance) < decimalToUnits(amount)
      ) {
        throw new BadRequestException(
          'Insufficient available wallet balance.',
        );
      }

      const reserveRows = await tx
        .select()
        .from(financialAccounts)
        .where(
          and(
            eq(financialAccounts.code, RESERVE_ACCOUNT_CODE),
            eq(financialAccounts.isActive, true),
          ),
        )
        .limit(1);

      const reserveAccount = reserveRows[0];

      if (!reserveAccount) {
        throw new NotFoundException(
          'The withdrawal reserve account is not configured.',
        );
      }

      const requestId = randomUUID();

      const reservation = await this.ledgerService.createAndPostInTransaction(
        tx,
        {
          transactionNumber: makeTransactionNumber('MWD-RESERVE'),
          transactionType: 'wallet_withdrawal',
          idempotencyKey: `wallet-withdrawal:${requestId}:reserve`,
          description: 'Reserve reseller wallet funds for withdrawal',
          referenceType: 'wallet_withdrawal_request',
          referenceId: requestId,
          createdBy: userId,
          entries: [
            {
              financialAccountId: wallet.financialAccountId,
              direction: 'debit',
              amount,
            },
            {
              financialAccountId: reserveAccount.id,
              direction: 'credit',
              amount,
            },
          ],
        },
      );

      const inserted = await tx
        .insert(walletWithdrawalRequests)
        .values({
          id: requestId,
          requestNumber: makeRequestNumber(),
          resellerUserId: userId,
          walletAccountId: wallet.id,
          amountUsdt: amount,
          withdrawalMethod: details.withdrawalMethod,
          cryptoNetwork: details.cryptoNetwork,
          destinationWalletAddress: details.destinationWalletAddress,
          bankCountryId: details.bankCountryId,
          beneficiaryName: details.beneficiaryName,
          bankName: details.bankName,
          bankAccountNumber: details.bankAccountNumber,
          bankIban: details.bankIban,
          bankSwiftBic: details.bankSwiftBic,
          bankAddress: details.bankAddress,
          bankAdditionalDetails: details.bankAdditionalDetails,
          status: 'pending',
          idempotencyKey,
          reservationLedgerTransactionId: reservation.transaction.id,
        })
        .returning();

      await tx.insert(adminAuditLogs).values({
        actorUserId: userId,
        action: 'wallet_withdrawal.submitted',
        targetType: 'wallet_withdrawal_request',
        targetId: requestId,
        afterData: {
          status: 'pending',
          amountUsdt: amount,
          withdrawalMethod: details.withdrawalMethod,
        },
        reason: 'Reseller submitted a withdrawal request.',
      });

      return inserted[0];
    });
  }

  async getMyWithdrawalRequests(userId: string) {
    return this.database.db
      .select()
      .from(walletWithdrawalRequests)
      .where(eq(walletWithdrawalRequests.resellerUserId, userId))
      .orderBy(desc(walletWithdrawalRequests.createdAt));
  }

  async getAdminWithdrawalRequests(
    adminUserId: string,
    status?: string,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      REVIEW_PERMISSION,
    );

    if (
      status &&
      !WITHDRAWAL_STATUSES.includes(
        status as (typeof WITHDRAWAL_STATUSES)[number],
      )
    ) {
      throw new BadRequestException('Invalid withdrawal status filter.');
    }

    const query = this.database.db
      .select()
      .from(walletWithdrawalRequests);

    if (status) {
      return query
        .where(
          eq(
            walletWithdrawalRequests.status,
            status as (typeof WITHDRAWAL_STATUSES)[number],
          ),
        )
        .orderBy(desc(walletWithdrawalRequests.createdAt));
    }

    return query.orderBy(desc(walletWithdrawalRequests.createdAt));
  }

  async reviewWithdrawal(
    adminUserId: string,
    withdrawalRequestId: string,
    input: ReviewWalletWithdrawalInput,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      REVIEW_PERMISSION,
    );

    const reason = clean(input.reason);

    if (!WITHDRAWAL_STATUSES.includes(input.status)) {
      throw new BadRequestException('Invalid withdrawal status.');
    }

    if (input.status === 'rejected' && !reason) {
      throw new BadRequestException(
        'A reason is required when rejecting a withdrawal.',
      );
    }

    if (input.status === 'on_hold' && !reason) {
      throw new BadRequestException(
        'A reason is required when placing a withdrawal on hold.',
      );
    }

    return this.database.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(walletWithdrawalRequests)
        .where(eq(walletWithdrawalRequests.id, withdrawalRequestId))
        .for('update')
        .limit(1);

      const request = rows[0];

      if (!request) {
        throw new NotFoundException('Withdrawal request not found.');
      }

      const allowedTransitions: Record<string, string[]> = {
        pending: ['under_review', 'approved', 'on_hold', 'rejected'],
        under_review: ['approved', 'processing', 'on_hold', 'rejected'],
        approved: ['processing', 'on_hold', 'rejected'],
        processing: ['on_hold', 'rejected'],
        on_hold: ['approved', 'processing', 'rejected'],
      };

      if (!allowedTransitions[request.status]?.includes(input.status)) {
        throw new ConflictException(
          `Cannot change withdrawal from ${request.status} to ${input.status}.`,
        );
      }

      let releaseLedgerTransactionId: string | null = null;

      if (input.status === 'rejected') {
        const walletRows = await tx
          .select()
          .from(walletAccounts)
          .where(eq(walletAccounts.id, request.walletAccountId))
          .limit(1);

        const wallet = walletRows[0];

        if (!wallet) {
          throw new NotFoundException('Reseller wallet not found.');
        }

        const reserveRows = await tx
          .select()
          .from(financialAccounts)
          .where(eq(financialAccounts.code, RESERVE_ACCOUNT_CODE))
          .limit(1);

        const reserveAccount = reserveRows[0];

        if (!reserveAccount || !reserveAccount.isActive) {
          throw new NotFoundException(
            'The withdrawal reserve account is unavailable.',
          );
        }

        const release = await this.ledgerService.createAndPostInTransaction(
          tx,
          {
            transactionNumber: makeTransactionNumber('MWD-RELEASE'),
            transactionType: 'wallet_withdrawal',
            idempotencyKey: `wallet-withdrawal:${request.id}:release`,
            description: 'Release reserved funds after withdrawal rejection',
            referenceType: 'wallet_withdrawal_request',
            referenceId: request.id,
            createdBy: adminUserId,
            entries: [
              {
                financialAccountId: reserveAccount.id,
                direction: 'debit',
                amount: request.amountUsdt,
              },
              {
                financialAccountId: wallet.financialAccountId,
                direction: 'credit',
                amount: request.amountUsdt,
              },
            ],
          },
        );

        releaseLedgerTransactionId = release.transaction.id;
      }

      const updatedRows = await tx
        .update(walletWithdrawalRequests)
        .set({
          status: input.status,
          reviewedBy: adminUserId,
          reviewedAt: new Date(),
          reviewReason: reason,
          releaseLedgerTransactionId,
          updatedAt: new Date(),
        })
        .where(eq(walletWithdrawalRequests.id, request.id))
        .returning();

      const updated = updatedRows[0];

      await tx.insert(adminAuditLogs).values({
        actorUserId: adminUserId,
        action: `wallet_withdrawal.${input.status}`,
        targetType: 'wallet_withdrawal_request',
        targetId: request.id,
        beforeData: {
          status: request.status,
          amountUsdt: request.amountUsdt,
        },
        afterData: {
          status: updated.status,
          amountUsdt: updated.amountUsdt,
          releaseLedgerTransactionId,
        },
        reason,
      });

      return updated;
    });
  }

  async confirmWithdrawalPayment(
    adminUserId: string,
    withdrawalRequestId: string,
    input: ConfirmWalletWithdrawalPaymentInput,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      PAY_PERMISSION,
    );

    return this.database.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(walletWithdrawalRequests)
        .where(eq(walletWithdrawalRequests.id, withdrawalRequestId))
        .for('update')
        .limit(1);

      const request = rows[0];

      if (!request) {
        throw new NotFoundException('Withdrawal request not found.');
      }

      if (!['approved', 'processing'].includes(request.status)) {
        throw new ConflictException(
          'Only approved or processing withdrawals can be completed.',
        );
      }

      let payoutTransactionHash: string | null = null;
      let payoutReference: string | null = null;
      let payoutLocalAmount: string | null = null;
      let payoutLocalCurrency: string | null = null;
      let payoutExchangeRate: string | null = null;

      if (request.withdrawalMethod === 'crypto') {
        payoutTransactionHash = clean(input.payoutTransactionHash);

        if (!payoutTransactionHash) {
          throw new BadRequestException(
            'A blockchain transaction hash is required.',
          );
        }
      } else {
        payoutReference = clean(input.payoutReference);

        if (!payoutReference) {
          throw new BadRequestException(
            'A bank payout reference is required.',
          );
        }

        if (
          !input.payoutLocalAmount ||
          !input.payoutLocalCurrency ||
          !input.payoutExchangeRate
        ) {
          throw new BadRequestException(
            'Local payout amount, currency, and exchange rate are required.',
          );
        }

        payoutLocalAmount = validateDecimal(
          input.payoutLocalAmount,
          'payoutLocalAmount',
        );

        payoutExchangeRate = validateDecimal(
          input.payoutExchangeRate,
          'payoutExchangeRate',
          12,
        );

        payoutLocalCurrency = input.payoutLocalCurrency.trim().toUpperCase();

        if (!/^[A-Z]{3}$/.test(payoutLocalCurrency)) {
          throw new BadRequestException(
            'Payout currency must be a three-letter currency code.',
          );
        }
      }

      const reserveRows = await tx
        .select()
        .from(financialAccounts)
        .where(eq(financialAccounts.code, RESERVE_ACCOUNT_CODE))
        .limit(1);

      const clearingRows = await tx
        .select()
        .from(financialAccounts)
        .where(eq(financialAccounts.code, PAYOUT_CLEARING_ACCOUNT_CODE))
        .limit(1);

      const reserveAccount = reserveRows[0];
      const clearingAccount = clearingRows[0];

      if (
        !reserveAccount ||
        !reserveAccount.isActive ||
        !clearingAccount ||
        !clearingAccount.isActive
      ) {
        throw new NotFoundException(
          'Withdrawal payout accounts are not configured or active.',
        );
      }

      const payout = await this.ledgerService.createAndPostInTransaction(
        tx,
        {
          transactionNumber: makeTransactionNumber('MWD-PAYOUT'),
          transactionType: 'wallet_withdrawal',
          idempotencyKey: `wallet-withdrawal:${request.id}:payout`,
          description: 'Record completed reseller withdrawal payout',
          referenceType: 'wallet_withdrawal_request',
          referenceId: request.id,
          createdBy: adminUserId,
          entries: [
            {
              financialAccountId: reserveAccount.id,
              direction: 'debit',
              amount: request.amountUsdt,
            },
            {
              financialAccountId: clearingAccount.id,
              direction: 'credit',
              amount: request.amountUsdt,
            },
          ],
        },
      );

      const now = new Date();

      const updatedRows = await tx
        .update(walletWithdrawalRequests)
        .set({
          status: 'completed',
          payoutLedgerTransactionId: payout.transaction.id,
          payoutTransactionHash,
          payoutReference,
          payoutLocalAmount,
          payoutLocalCurrency,
          payoutExchangeRate,
          payoutProofStoragePath: clean(input.payoutProofStoragePath),
          completedBy: adminUserId,
          completedAt: now,
          updatedAt: now,
        })
        .where(eq(walletWithdrawalRequests.id, request.id))
        .returning();

      const updated = updatedRows[0];

      await tx.insert(adminAuditLogs).values({
        actorUserId: adminUserId,
        action: 'wallet_withdrawal.completed',
        targetType: 'wallet_withdrawal_request',
        targetId: request.id,
        beforeData: {
          status: request.status,
          amountUsdt: request.amountUsdt,
        },
        afterData: {
          status: 'completed',
          amountUsdt: request.amountUsdt,
          payoutLedgerTransactionId: payout.transaction.id,
          payoutTransactionHash,
          payoutReference,
          payoutLocalAmount,
          payoutLocalCurrency,
          payoutExchangeRate,
        },
        reason: 'Admin confirmed the external withdrawal payment.',
      });

      return updated;
    });
  }
}
