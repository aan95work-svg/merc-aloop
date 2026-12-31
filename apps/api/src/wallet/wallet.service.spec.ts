
import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseService } from '../db/database.service.js';
import { WalletService } from './wallet.service.js';

function makeSelectQuery(result: unknown[]) {
  const query = {
    from: vi.fn(),
    where: vi.fn(),
    innerJoin: vi.fn(),
    limit: vi.fn().mockResolvedValue(result),
  };

  query.from.mockReturnValue(query);
  query.where.mockReturnValue(query);
  query.innerJoin.mockReturnValue(query);

  Object.defineProperty(query, 'then', {
    value: (
      resolve: (value: unknown[]) => unknown,
      reject?: (reason: unknown) => unknown,
    ) => Promise.resolve(result).then(resolve, reject),
  });

  return query;
}

describe('WalletService', () => {
  let service: WalletService;
  let selectResults: unknown[][];
  let select: ReturnType<typeof vi.fn>;
  let insert: ReturnType<typeof vi.fn>;
  let transaction: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    selectResults = [];

    select = vi.fn(() =>
      makeSelectQuery(selectResults.shift() ?? []),
    );

    insert = vi.fn(() => {
      const chain = {
        values: vi.fn(),
        onConflictDoNothing: vi.fn().mockResolvedValue(undefined),
      };

      chain.values.mockReturnValue(chain);

      return chain;
    });

    const tx = {
      select,
      insert,
    };

    transaction = vi.fn(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        callback(tx),
    );

    const database = {
      db: {
        transaction,
        select,
      },
    } as unknown as DatabaseService;

    service = new WalletService(database);
  });

  describe('getOrCreateWallet', () => {
    it('should reject an empty user ID', async () => {
      await expect(
        service.getOrCreateWallet(''),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(transaction).not.toHaveBeenCalled();
    });

    it('should reject a user without a profile', async () => {
      selectResults = [[]];

      await expect(
        service.getOrCreateWallet('user-123'),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(insert).not.toHaveBeenCalled();
    });

    it('should reject a user without the reseller role', async () => {
      selectResults = [
        [{ id: 'user-123' }],
        [],
      ];

      await expect(
        service.getOrCreateWallet('user-123'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(insert).not.toHaveBeenCalled();
    });

    it('should create and return a reseller wallet', async () => {
      const account = {
        id: 'financial-account-123',
        accountType: 'liability',
        currency: 'USDT',
        isSystemAccount: false,
        isActive: true,
      };

      const wallet = {
        id: 'wallet-123',
        userId: 'user-123',
        financialAccountId: 'financial-account-123',
        currency: 'USDT',
        status: 'active',
      };

      selectResults = [
        [{ id: 'user-123' }],
        [{ roleId: 'reseller-role-id' }],
        [account],
        [wallet],
      ];

      await expect(
        service.getOrCreateWallet('user-123'),
      ).resolves.toEqual(wallet);

      expect(transaction).toHaveBeenCalledTimes(1);
      expect(insert).toHaveBeenCalledTimes(2);
      expect(select).toHaveBeenCalledTimes(4);
    });
  });

  describe('getWalletBalance', () => {
    it('should reject an empty user ID', async () => {
      await expect(
        service.getWalletBalance(''),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(select).not.toHaveBeenCalled();
    });

    it('should reject a user without the reseller role', async () => {
      selectResults = [[]];

      await expect(
        service.getWalletBalance('user-123'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(select).toHaveBeenCalledTimes(1);
    });

    it('should reject a reseller without a wallet', async () => {
      selectResults = [
        [{ roleId: 'reseller-role-id' }],
        [],
      ];

      await expect(
        service.getWalletBalance('user-123'),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(select).toHaveBeenCalledTimes(2);
    });

    it('should return the balance calculated from posted ledger entries', async () => {
      const wallet = {
        id: 'wallet-123',
        userId: 'user-123',
        financialAccountId: 'financial-account-123',
        currency: 'USDT',
        status: 'active',
      };

      selectResults = [
        [{ roleId: 'reseller-role-id' }],
        [wallet],
        [{ balance: '42.50000000' }],
      ];

      await expect(
        service.getWalletBalance('user-123'),
      ).resolves.toEqual({
        walletId: 'wallet-123',
        userId: 'user-123',
        currency: 'USDT',
        status: 'active',
        balance: '42.50000000',
      });

      expect(select).toHaveBeenCalledTimes(3);
    });
  });
});
