
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import {
  financialAccounts,
  ledgerEntries,
  ledgerTransactions,
} from '../db/schema.js';

type TransactionType =
  typeof ledgerTransactions.$inferInsert.transactionType;

type EntryDirection =
  typeof ledgerEntries.$inferInsert.direction;

type DatabaseTransaction = Parameters<
  Parameters<DatabaseService['db']['transaction']>[0]
>[0];

export interface CreateLedgerEntryInput {
  financialAccountId: string;
  direction: EntryDirection;
  amount: string;
}

export interface CreateLedgerTransactionInput {
  transactionNumber: string;
  transactionType: TransactionType;
  idempotencyKey: string;
  description?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  createdBy?: string | null;
  entries: CreateLedgerEntryInput[];
}

const DECIMAL_SCALE = 100_000_000n;

function toUnits(value: string): bigint {
  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,8})?$/.test(value)) {
    throw new BadRequestException(
      'Amount must be a positive USDT decimal with up to 8 decimal places.',
    );
  }

  const [whole, fraction = ''] = value.split('.');

  return (
    BigInt(whole) * DECIMAL_SCALE +
    BigInt(fraction.padEnd(8, '0'))
  );
}

function validateEntries(entries: CreateLedgerEntryInput[]): void {
  if (entries.length < 2) {
    throw new BadRequestException(
      'A ledger transaction requires at least two entries.',
    );
  }

  let totalDebits = 0n;
  let totalCredits = 0n;

  for (const entry of entries) {
    if (!entry.financialAccountId) {
      throw new BadRequestException(
        'Every ledger entry requires a financial account.',
      );
    }

    const amount = toUnits(entry.amount);

    if (amount <= 0n) {
      throw new BadRequestException(
        'Ledger entry amounts must be greater than zero.',
      );
    }

    if (entry.direction === 'debit') {
      totalDebits += amount;
    } else {
      totalCredits += amount;
    }
  }

  if (totalDebits === 0n || totalCredits === 0n) {
    throw new BadRequestException(
      'A transaction must contain both debit and credit entries.',
    );
  }

  if (totalDebits !== totalCredits) {
    throw new BadRequestException(
      'Ledger transaction is unbalanced. Total debits must equal total credits.',
    );
  }
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  return 'code' in error && error.code === '23505';
}

function normalizeEntries(
  entries: Array<{
    financialAccountId: string;
    direction: string;
    amount: string | number;
  }>,
): string {
  const normalized = entries.map((entry) => ({
    financialAccountId: entry.financialAccountId,
    direction: entry.direction,
    amount: toUnits(String(entry.amount)).toString(),
  }));

  normalized.sort((a, b) => {
    const left = JSON.stringify(a);
    const right = JSON.stringify(b);

    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  });

  return JSON.stringify(normalized);
}

@Injectable()
export class LedgerService {
  constructor(private readonly database: DatabaseService) {}

  // Keeps the existing standalone ledger-posting behavior.
  // This method creates and manages its own database transaction.
  async createAndPost(input: CreateLedgerTransactionInput) {
    const normalizedInput = this.normalizeInput(input);

    validateEntries(normalizedInput.entries);

    const existing = await this.findByIdempotencyKey(
      normalizedInput.idempotencyKey,
    );

    if (existing) {
      return this.returnExisting(existing, normalizedInput);
    }

    try {
      return await this.database.db.transaction(async (tx) => {
        return this.createAndPostInTransaction(
          tx,
          normalizedInput,
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        const duplicate = await this.findByIdempotencyKey(
          normalizedInput.idempotencyKey,
        );

        if (duplicate) {
          return this.returnExisting(
            duplicate,
            normalizedInput,
          );
        }
      }

      throw error;
    }
  }

  // Allows another service to post ledger entries using its
  // existing database transaction.
  //
  // Deposit approval will use this method so the deposit status,
  // ledger entries, and audit log can commit or roll back together.
  async createAndPostInTransaction(
    tx: DatabaseTransaction,
    input: CreateLedgerTransactionInput,
  ) {
    const normalizedInput = this.normalizeInput(input);

    validateEntries(normalizedInput.entries);

    const [existingTransaction] = await tx
      .select()
      .from(ledgerTransactions)
      .where(
        eq(
          ledgerTransactions.idempotencyKey,
          normalizedInput.idempotencyKey,
        ),
      )
      .limit(1);

    if (existingTransaction) {
      const existingEntries = await tx
        .select()
        .from(ledgerEntries)
        .where(
          eq(
            ledgerEntries.transactionId,
            existingTransaction.id,
          ),
        );

      return this.returnExisting(
        {
          transaction: existingTransaction,
          entries: existingEntries,
        },
        normalizedInput,
      );
    }

    const accountIds = [
      ...new Set(
        normalizedInput.entries.map(
          (entry) => entry.financialAccountId,
        ),
      ),
    ];

    const accounts = await tx
      .select({
        id: financialAccounts.id,
        currency: financialAccounts.currency,
        isActive: financialAccounts.isActive,
      })
      .from(financialAccounts)
      .where(inArray(financialAccounts.id, accountIds));

    if (accounts.length !== accountIds.length) {
      throw new BadRequestException(
        'One or more financial accounts do not exist.',
      );
    }

    if (
      accounts.some(
        (account) =>
          !account.isActive || account.currency !== 'USDT',
      )
    ) {
      throw new BadRequestException(
        'All ledger accounts must be active USDT accounts.',
      );
    }

    const [transaction] = await tx
      .insert(ledgerTransactions)
      .values({
        transactionNumber: normalizedInput.transactionNumber,
        transactionType: normalizedInput.transactionType,
        idempotencyKey: normalizedInput.idempotencyKey,
        referenceType: normalizedInput.referenceType,
        referenceId: normalizedInput.referenceId,
        description: normalizedInput.description,
        createdBy: normalizedInput.createdBy,
        status: 'draft',
      })
      .returning();

    const entries = await tx
      .insert(ledgerEntries)
      .values(
        normalizedInput.entries.map((entry) => ({
          transactionId: transaction.id,
          financialAccountId: entry.financialAccountId,
          direction: entry.direction,
          amount: entry.amount,
          currency: 'USDT',
        })),
      )
      .returning();

    const [postedTransaction] = await tx
      .update(ledgerTransactions)
      .set({
        status: 'posted',
        postedAt: new Date(),
      })
      .where(
        and(
          eq(ledgerTransactions.id, transaction.id),
          eq(ledgerTransactions.status, 'draft'),
        ),
      )
      .returning();

    if (!postedTransaction) {
      throw new ConflictException(
        'Ledger transaction could not be posted.',
      );
    }

    return {
      transaction: postedTransaction,
      entries,
      alreadyProcessed: false,
    };
  }

  private normalizeInput(
    input: CreateLedgerTransactionInput,
  ): CreateLedgerTransactionInput {
    const transactionNumber = input.transactionNumber.trim();
    const idempotencyKey = input.idempotencyKey.trim();

    if (!transactionNumber || !idempotencyKey) {
      throw new BadRequestException(
        'Transaction number and idempotency key are required.',
      );
    }

    if (!input.entries || input.entries.length < 2) {
      throw new BadRequestException(
        'At least two ledger entries are required.',
      );
    }

    return {
      ...input,
      transactionNumber,
      idempotencyKey,
      referenceType: input.referenceType?.trim() || null,
      referenceId: input.referenceId?.trim() || null,
      description: input.description?.trim() || null,
    };
  }

  private async findByIdempotencyKey(idempotencyKey: string) {
    const [transaction] = await this.database.db
      .select()
      .from(ledgerTransactions)
      .where(
        eq(ledgerTransactions.idempotencyKey, idempotencyKey),
      )
      .limit(1);

    if (!transaction) {
      return null;
    }

    const entries = await this.database.db
      .select()
      .from(ledgerEntries)
      .where(eq(ledgerEntries.transactionId, transaction.id));

    return { transaction, entries };
  }

  private returnExisting(
    existing: NonNullable<
      Awaited<ReturnType<LedgerService['findByIdempotencyKey']>>
    >,
    input: CreateLedgerTransactionInput,
  ) {
    if (existing.transaction.status !== 'posted') {
      throw new ConflictException(
        'An existing transaction with this idempotency key is not posted.',
      );
    }

    const sameTransaction =
      existing.transaction.transactionNumber ===
        input.transactionNumber &&
      existing.transaction.transactionType ===
        input.transactionType &&
      existing.transaction.description ===
        (input.description ?? null) &&
      existing.transaction.referenceType ===
        (input.referenceType ?? null) &&
      existing.transaction.referenceId ===
        (input.referenceId ?? null) &&
      existing.transaction.createdBy ===
        (input.createdBy ?? null);

    const sameEntries =
      normalizeEntries(existing.entries) ===
      normalizeEntries(input.entries);

    if (!sameTransaction || !sameEntries) {
      throw new ConflictException(
        'This idempotency key has already been used with a different transaction payload.',
      );
    }

    return {
      ...existing,
      alreadyProcessed: true,
    };
  }
}
