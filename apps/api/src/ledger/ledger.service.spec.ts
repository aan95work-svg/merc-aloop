
import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseService } from '../db/database.service.js';
import {
  CreateLedgerTransactionInput,
  LedgerService,
} from './ledger.service.js';

describe('LedgerService', () => {
  let service: LedgerService;
  let select: ReturnType<typeof vi.fn>;
  let transaction: ReturnType<typeof vi.fn>;
  let existingTransaction: Record<string, unknown>;
  let existingEntries: Record<string, unknown>[];

  const validInput: CreateLedgerTransactionInput = {
    transactionNumber: 'TX-1001',
    transactionType: 'wallet_deposit',
    idempotencyKey: 'deposit-user-123-001',
    description: 'Wallet deposit',
    referenceType: 'deposit',
    referenceId: 'deposit-123',
    createdBy: 'admin-123',
    entries: [
      {
        financialAccountId: 'cash-account',
        direction: 'debit',
        amount: '10.00',
      },
      {
        financialAccountId: 'wallet-account',
        direction: 'credit',
        amount: '10.00',
      },
    ],
  };

  function makeSelectQuery(result: unknown[]) {
    const query = {
      from: vi.fn(),
      where: vi.fn(),
      limit: vi.fn().mockResolvedValue(result),
    };

    query.from.mockReturnValue(query);
    query.where.mockReturnValue(query);

    Object.defineProperty(query, 'then', {
      value: (
        resolve: (value: unknown[]) => unknown,
        reject?: (reason: unknown) => unknown,
      ) => Promise.resolve(result).then(resolve, reject),
    });

    return query;
  }

  beforeEach(() => {
    existingTransaction = {
      id: 'ledger-transaction-123',
      transactionNumber: 'TX-1001',
      transactionType: 'wallet_deposit',
      idempotencyKey: 'deposit-user-123-001',
      description: 'Wallet deposit',
      referenceType: 'deposit',
      referenceId: 'deposit-123',
      createdBy: 'admin-123',
      status: 'posted',
    };

    existingEntries = [
      {
        financialAccountId: 'cash-account',
        direction: 'debit',
        amount: '10.00000000',
      },
      {
        financialAccountId: 'wallet-account',
        direction: 'credit',
        amount: '10.00000000',
      },
    ];

    select = vi.fn()
      .mockReturnValueOnce(
        makeSelectQuery([existingTransaction]),
      )
      .mockReturnValueOnce(
        makeSelectQuery(existingEntries),
      );

    transaction = vi.fn();

    const database = {
      db: {
        select,
        transaction,
      },
    } as unknown as DatabaseService;

    service = new LedgerService(database);
  });

  it('should return an existing transaction for an identical retry', async () => {
    const result = await service.createAndPost(validInput);

    expect(result.alreadyProcessed).toBe(true);
    expect(result.transaction).toEqual(existingTransaction);
    expect(result.entries).toEqual(existingEntries);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('should reject the same idempotency key with a different amount', async () => {
    const changedInput = {
      ...validInput,
      entries: [
        {
          financialAccountId: 'cash-account',
          direction: 'debit' as const,
          amount: '20.00',
        },
        {
          financialAccountId: 'wallet-account',
          direction: 'credit' as const,
          amount: '20.00',
        },
      ],
    };

    await expect(
      service.createAndPost(changedInput),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('should reject the same idempotency key with a different financial account', async () => {
    const changedInput = {
      ...validInput,
      entries: [
        {
          financialAccountId: 'different-cash-account',
          direction: 'debit' as const,
          amount: '10.00',
        },
        {
          financialAccountId: 'wallet-account',
          direction: 'credit' as const,
          amount: '10.00',
        },
      ],
    };

    await expect(
      service.createAndPost(changedInput),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('should reject an existing transaction that is not posted', async () => {
    existingTransaction.status = 'draft';

    await expect(
      service.createAndPost(validInput),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('should treat equivalent decimal amounts as the same payload', async () => {
    const equivalentInput = {
      ...validInput,
      entries: [
        {
          financialAccountId: 'cash-account',
          direction: 'debit' as const,
          amount: '10',
        },
        {
          financialAccountId: 'wallet-account',
          direction: 'credit' as const,
          amount: '10.0',
        },
      ],
    };

    const result = await service.createAndPost(equivalentInput);

    expect(result.alreadyProcessed).toBe(true);
  });

  it('should reuse an identical posted transaction inside an existing database transaction', async () => {
    const txSelect = vi.fn()
      .mockReturnValueOnce(
        makeSelectQuery([existingTransaction]),
      )
      .mockReturnValueOnce(
        makeSelectQuery(existingEntries),
      );

    const tx = {
      select: txSelect,
    };

    const result = await service.createAndPostInTransaction(
      tx as never,
      validInput,
    );

    expect(result.alreadyProcessed).toBe(true);
    expect(result.transaction).toEqual(existingTransaction);
    expect(result.entries).toEqual(existingEntries);
    expect(txSelect).toHaveBeenCalledTimes(2);

    // This method must use the supplied transaction,
    // not open a separate database transaction.
    expect(transaction).not.toHaveBeenCalled();
  });
});
