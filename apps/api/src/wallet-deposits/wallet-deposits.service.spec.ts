
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { DatabaseService } from '../db/database.service.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { WalletDepositsService } from './wallet-deposits.service.js';


function makeSelectQuery(result: unknown[]) {
  const query = {
    from: vi.fn(),
    where: vi.fn(),
    limit: vi.fn().mockResolvedValue(result),
    for: vi.fn(),
    orderBy: vi.fn().mockResolvedValue(result),
  };

  query.from.mockReturnValue(query);
  query.where.mockReturnValue(query);
  query.for.mockReturnValue(query);

  return query;
}


describe('WalletDepositsService', () => {
  let service: WalletDepositsService;

  let insert: ReturnType<typeof vi.fn>;
  let insertValues: ReturnType<typeof vi.fn>;
  let insertReturning: ReturnType<typeof vi.fn>;

  let update: ReturnType<typeof vi.fn>;
  let updateSet: ReturnType<typeof vi.fn>;
  let updateWhere: ReturnType<typeof vi.fn>;
  let updateReturning: ReturnType<typeof vi.fn>;

  let getOrCreateWallet: ReturnType<typeof vi.fn>;
  let requirePermission: ReturnType<typeof vi.fn>;
  let createAndPostInTransaction: ReturnType<typeof vi.fn>;

  let select: ReturnType<typeof vi.fn>;
  let transaction: ReturnType<typeof vi.fn>;

  let selectResults: unknown[][];

  const depositRequestId =
    '11111111-1111-4111-8111-111111111111';

  const activeDepositAddress = {
    id: 'deposit-address-123',
    paymentAsset: 'USDT',
    paymentNetwork: 'TRC20',
    walletAddress: 'TExampleReceivingAddress123',
    isActive: true,
  };

  const clearingAccount = {
    id: 'clearing-account-123',
    code: 'DEPOSIT-CLEARING-USDT',
    accountType: 'asset',
    currency: 'USDT',
    isActive: true,
    isSystemAccount: true,
  };

  const resellerWallet = {
    id: 'wallet-123',
    userId: 'reseller-123',
    financialAccountId: 'wallet-financial-account-123',
    currency: 'USDT',
    status: 'active',
  };

  const walletFinancialAccount = {
    id: 'wallet-financial-account-123',
    accountType: 'liability',
    currency: 'USDT',
    isActive: true,
    isSystemAccount: false,
  };

  function makeCryptoRequest() {
    return {
      id: depositRequestId,
      requestNumber: 'MLD-CRYPTO-001',
      resellerUserId: 'reseller-123',
      walletAccountId: 'wallet-123',

      // Final USDT credit is assigned by admin approval.
      amountUsdt: null,

      paymentMethod: 'crypto',
      paymentAsset: 'USDT',
      paymentAmount: '100',
      paymentReference: 'blockchain-tx-123',
      paymentNetwork: 'TRC20',
      receivingAddress: activeDepositAddress.walletAddress,

      localAmount: null,
      localCurrency: null,
      exchangeRateUsdt: null,
      proofStoragePath: 'reseller-123/proof.png',
      idempotencyKey: 'deposit-attempt-123',
      status: 'pending',
    };
  }

  function makeBankRequest() {
    return {
      id: depositRequestId,
      requestNumber: 'MLD-BANK-001',
      resellerUserId: 'reseller-123',
      walletAccountId: 'wallet-123',
      amountUsdt: null,
      paymentMethod: 'bank_transfer',
      paymentReference: 'BANK-REF-123',
      paymentAsset: null,
      paymentAmount: null,
      paymentNetwork: null,
      receivingAddress: null,
      localAmount: '25000',
      localCurrency: 'PKR',
      exchangeRateUsdt: null,
      proofStoragePath: 'reseller-123/bank-proof.png',
      status: 'pending',
    };
  }

  function prepareApprovalSelectResults(request: unknown) {
    selectResults = [
      [request],
      [clearingAccount],
      [resellerWallet],
      [walletFinancialAccount],
    ];
  }

  beforeEach(() => {
    selectResults = [];

    insertReturning = vi.fn();

    const insertChain = {
      values: vi.fn(),
      returning: insertReturning,
      then: (
        resolve: (value: unknown) => unknown,
        reject?: (reason: unknown) => unknown,
      ) => Promise.resolve(undefined).then(resolve, reject),
    };

    insertValues = insertChain.values;
    insertValues.mockReturnValue(insertChain);

    insert = vi.fn(() => insertChain);

    updateReturning = vi.fn();

    const updateChain = {
      set: vi.fn(),
      where: vi.fn(),
      returning: updateReturning,
    };

    updateSet = updateChain.set;
    updateWhere = updateChain.where;

    updateSet.mockReturnValue(updateChain);
    updateWhere.mockReturnValue(updateChain);

    update = vi.fn(() => updateChain);

    getOrCreateWallet = vi.fn().mockResolvedValue({
      id: 'wallet-123',
      userId: 'reseller-123',
      currency: 'USDT',
      status: 'active',
    });

    requirePermission = vi.fn().mockResolvedValue(undefined);

    createAndPostInTransaction = vi.fn().mockResolvedValue({
      transaction: {
        id: 'ledger-transaction-123',
        status: 'posted',
      },
      entries: [],
      alreadyProcessed: false,
    });

    select = vi.fn(() =>
      makeSelectQuery(selectResults.shift() ?? []),
    );

    const tx = {
      insert,
      select,
      update,
    };

    transaction = vi.fn(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        callback(tx),
    );

    const database = {
      db: {
        insert,
        select,
        transaction,
      },
    } as unknown as DatabaseService;

    const permissions = {
      requirePermission,
    } as unknown as PermissionsService;

    const wallet = {
      getOrCreateWallet,
    } as unknown as WalletService;

    const ledger = {
      createAndPostInTransaction,
    } as unknown as LedgerService;

    service = new WalletDepositsService(
      database,
      permissions,
      wallet,
      ledger,
    );
  });

  describe('createCryptoDepositRequest', () => {
    const validInput = {
      paymentAsset: 'USDT' as const,
      paymentNetwork: 'TRC20' as const,
      paymentAmount: '100.00000000',
      paymentReference: 'blockchain-tx-123',
      proofStoragePath: 'reseller-123/proof.png',
      idempotencyKey: 'deposit-attempt-123',
    };

    it('should create a pending crypto deposit request using the active receiving address', async () => {
      selectResults = [[activeDepositAddress]];

      const savedRequest = {
        ...makeCryptoRequest(),
      };

      insertReturning.mockResolvedValue([savedRequest]);

      await expect(
        service.createCryptoDepositRequest(
          'reseller-123',
          validInput,
        ),
      ).resolves.toEqual(savedRequest);

      expect(select).toHaveBeenCalledTimes(1);

      expect(getOrCreateWallet).toHaveBeenCalledWith(
        'reseller-123',
      );

      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({
          resellerUserId: 'reseller-123',
          walletAccountId: 'wallet-123',
          amountUsdt: null,
          paymentMethod: 'crypto',
          paymentAsset: 'USDT',
          paymentAmount: '100',
          paymentReference: 'blockchain-tx-123',
          paymentNetwork: 'TRC20',
          receivingAddress: activeDepositAddress.walletAddress,
          status: 'pending',
        }),
      );

      expect(requirePermission).not.toHaveBeenCalled();
    });

    it('should reject an invalid crypto payment amount', async () => {
      await expect(
        service.createCryptoDepositRequest(
          'reseller-123',
          {
            ...validInput,
            paymentAmount: '-100',
          },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(select).not.toHaveBeenCalled();
      expect(getOrCreateWallet).not.toHaveBeenCalled();
      expect(insert).not.toHaveBeenCalled();
    });

    it('should reject a public proof URL', async () => {
      await expect(
        service.createCryptoDepositRequest(
          'reseller-123',
          {
            ...validInput,
            proofStoragePath: 'https://example.com/proof.png',
          },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(select).not.toHaveBeenCalled();
      expect(insert).not.toHaveBeenCalled();
    });

    it('should reject an empty reseller ID', async () => {
      await expect(
        service.createCryptoDepositRequest(
          '',
          validInput,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(select).not.toHaveBeenCalled();
      expect(getOrCreateWallet).not.toHaveBeenCalled();
    });

    it('should reject an invalid asset and network combination', async () => {
      await expect(
        service.createCryptoDepositRequest(
          'reseller-123',
          {
            ...validInput,
            paymentAsset: 'BTC' as const,
            paymentNetwork: 'TRC20' as const,
          },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(select).not.toHaveBeenCalled();
      expect(getOrCreateWallet).not.toHaveBeenCalled();
    });

    it('should reject a deposit when no active receiving address exists', async () => {
      selectResults = [[]];

      await expect(
        service.createCryptoDepositRequest(
          'reseller-123',
          validInput,
        ),
      ).rejects.toThrow(
        'Deposits for this payment asset and network are not currently available.',
      );

      expect(getOrCreateWallet).not.toHaveBeenCalled();
      expect(insert).not.toHaveBeenCalled();
    });

    it('should reject a duplicate deposit or transaction reference', async () => {
      selectResults = [[activeDepositAddress]];

      insertReturning.mockRejectedValue({
        code: '23505',
      });

      await expect(
        service.createCryptoDepositRequest(
          'reseller-123',
          validInput,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('getActiveDepositAddresses', () => {
    it('should return active receiving addresses', async () => {
      selectResults = [[activeDepositAddress]];

      await expect(
        service.getActiveDepositAddresses(),
      ).resolves.toEqual([activeDepositAddress]);

      expect(select).toHaveBeenCalledTimes(1);
    });
  });

  describe('createBankDeposit', () => {
    const validInput = {
      mercaloopUid: '12345',
      localAmount: '25000',
      localCurrency: 'PKR',
      paymentReference: 'BANK-REF-123',
      proofStoragePath: 'reseller-123/bank-proof.png',
    };

    it('should record a pending bank deposit using the reseller UID', async () => {
      const savedRequest = {
        id: 'bank-deposit-123',
        resellerUserId: 'reseller-123',
        walletAccountId: 'wallet-123',
        amountUsdt: null,
        localAmount: '25000',
        localCurrency: 'PKR',
        exchangeRateUsdt: null,
        paymentMethod: 'bank_transfer',
        paymentReference: 'BANK-REF-123',
        status: 'pending',
      };

      selectResults = [
        [{
          id: 'reseller-123',
          uid: '12345',
        }],
      ];

      insertReturning.mockResolvedValue([savedRequest]);

      await expect(
        service.createBankDeposit(
          'admin-123',
          validInput,
        ),
      ).resolves.toEqual(savedRequest);

      expect(requirePermission).toHaveBeenCalledWith(
        'admin-123',
        'wallet_deposit.review',
      );

      expect(select).toHaveBeenCalledTimes(1);

      expect(getOrCreateWallet).toHaveBeenCalledWith(
        'reseller-123',
      );

      expect(transaction).toHaveBeenCalledTimes(1);

      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({
          resellerUserId: 'reseller-123',
          walletAccountId: 'wallet-123',
          amountUsdt: null,
          localAmount: '25000',
          localCurrency: 'PKR',
          exchangeRateUsdt: null,
          paymentMethod: 'bank_transfer',
          paymentReference: 'BANK-REF-123',
          status: 'pending',
        }),
      );
    });

    it('should reject an invalid five-digit UID', async () => {
      await expect(
        service.createBankDeposit(
          'admin-123',
          {
            ...validInput,
            mercaloopUid: '01234',
          },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(select).not.toHaveBeenCalled();
      expect(transaction).not.toHaveBeenCalled();
    });

    it('should reject an unsupported currency format', async () => {
      await expect(
        service.createBankDeposit(
          'admin-123',
          {
            ...validInput,
            localCurrency: 'PK',
          },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(select).not.toHaveBeenCalled();
      expect(transaction).not.toHaveBeenCalled();
    });

    it('should reject a bank deposit when the reseller UID is not found', async () => {
      selectResults = [[]];

      await expect(
        service.createBankDeposit(
          'admin-123',
          validInput,
        ),
      ).rejects.toThrow(
        'No MercaLoop account was found with this UID.',
      );

      expect(getOrCreateWallet).not.toHaveBeenCalled();
      expect(transaction).not.toHaveBeenCalled();
    });

    it('should reject bank recording without deposit review permission', async () => {
      requirePermission.mockRejectedValue(
        new ForbiddenException(),
      );

      await expect(
        service.createBankDeposit(
          'admin-123',
          validInput,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(select).not.toHaveBeenCalled();
      expect(transaction).not.toHaveBeenCalled();
    });
  });

  describe('reviewDeposit', () => {
    const reviewReason = 'Payment verified by the administrator.';

    it('should approve a crypto deposit using the admin-entered USDT amount', async () => {
      prepareApprovalSelectResults(makeCryptoRequest());

      const updatedRequest = {
        ...makeCryptoRequest(),
        amountUsdt: '95.50',
        status: 'approved',
        ledgerTransactionId: 'ledger-transaction-123',
      };

      updateReturning.mockResolvedValue([updatedRequest]);

      const result = await service.reviewDeposit(
        'admin-123',
        depositRequestId,
        {
          decision: 'approved',
          reason: reviewReason,
          approvedAmountUsdt: '95.50',
        },
      );

      expect(result.request).toEqual(updatedRequest);

      expect(result.ledgerTransaction).toEqual({
        id: 'ledger-transaction-123',
        status: 'posted',
      });

      expect(createAndPostInTransaction).toHaveBeenCalledTimes(1);

      expect(createAndPostInTransaction).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          transactionType: 'wallet_deposit',
          idempotencyKey: `wallet-deposit:${depositRequestId}`,
          referenceType: 'wallet_deposit_request',
          referenceId: depositRequestId,
          createdBy: 'admin-123',
          entries: [
            {
              financialAccountId: 'clearing-account-123',
              direction: 'debit',
              amount: '95.5',
            },
            {
              financialAccountId: 'wallet-financial-account-123',
              direction: 'credit',
              amount: '95.5',
            },
          ],
        }),
      );

      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          amountUsdt: '95.5',
          status: 'approved',
          reviewedBy: 'admin-123',
          ledgerTransactionId: 'ledger-transaction-123',
        }),
      );

      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'wallet_deposit.approved',
          targetId: depositRequestId,
          reason: reviewReason,
        }),
      );
    });

    it('should reject crypto approval when the admin USDT amount is missing', async () => {
      prepareApprovalSelectResults(makeCryptoRequest());

      await expect(
        service.reviewDeposit(
          'admin-123',
          depositRequestId,
          {
            decision: 'approved',
            reason: reviewReason,
          },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(createAndPostInTransaction).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });

    it('should convert 25,000 PKR into exactly 89.25 USDT', async () => {
      prepareApprovalSelectResults(makeBankRequest());

      const updatedRequest = {
        ...makeBankRequest(),
        amountUsdt: '89.25',
        exchangeRateUsdt: '280.11204482',
        status: 'approved',
        ledgerTransactionId: 'ledger-transaction-123',
      };

      updateReturning.mockResolvedValue([updatedRequest]);

      const result = await service.reviewDeposit(
        'admin-123',
        depositRequestId,
        {
          decision: 'approved',
          reason: reviewReason,
          exchangeRateUsdt: '280.11204482',
        },
      );

      expect(result.request).toEqual(updatedRequest);

      expect(createAndPostInTransaction).toHaveBeenCalledTimes(1);

      expect(createAndPostInTransaction).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          entries: [
            {
              financialAccountId: 'clearing-account-123',
              direction: 'debit',
              amount: '89.25',
            },
            {
              financialAccountId: 'wallet-financial-account-123',
              direction: 'credit',
              amount: '89.25',
            },
          ],
        }),
      );

      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          amountUsdt: '89.25',
          exchangeRateUsdt: '280.11204482',
          status: 'approved',
        }),
      );
    });

    it('should reject bank approval when the exchange rate is missing', async () => {
      prepareApprovalSelectResults(makeBankRequest());

      await expect(
        service.reviewDeposit(
          'admin-123',
          depositRequestId,
          {
            decision: 'approved',
            reason: reviewReason,
          },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(createAndPostInTransaction).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });

    it('should reject a deposit without creating a ledger transaction', async () => {
      const request = makeCryptoRequest();

      prepareApprovalSelectResults(request);

      const updatedRequest = {
        ...request,
        status: 'rejected',
        reviewedBy: 'admin-123',
        reviewReason,
      };

      updateReturning.mockResolvedValue([updatedRequest]);

      const result = await service.reviewDeposit(
        'admin-123',
        depositRequestId,
        {
          decision: 'rejected',
          reason: reviewReason,
        },
      );

      expect(result.request).toEqual(updatedRequest);
      expect(result.ledgerTransaction).toBeNull();

      expect(createAndPostInTransaction).not.toHaveBeenCalled();

      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'rejected',
          reviewedBy: 'admin-123',
          reviewReason,
        }),
      );

      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'wallet_deposit.rejected',
          targetId: depositRequestId,
          reason: reviewReason,
        }),
      );
    });

    it('should prevent a second approval of an already reviewed deposit', async () => {
      selectResults = [[
        {
          ...makeCryptoRequest(),
          status: 'approved',
        },
      ]];

      await expect(
        service.reviewDeposit(
          'admin-123',
          depositRequestId,
          {
            decision: 'approved',
            reason: reviewReason,
            approvedAmountUsdt: '100',
          },
        ),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(createAndPostInTransaction).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
      expect(insert).not.toHaveBeenCalled();
    });

    it('should reject an invalid deposit request ID', async () => {
      await expect(
        service.reviewDeposit(
          'admin-123',
          'invalid-id',
          {
            decision: 'approved',
            reason: reviewReason,
            approvedAmountUsdt: '100',
          },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(transaction).not.toHaveBeenCalled();
    });
  });

  describe('admin permission checks', () => {
    it('should reject an admin without deposit review permission', async () => {
      requirePermission.mockRejectedValue(
        new ForbiddenException(),
      );

      await expect(
        service.getAdminDepositRequests('admin-123'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(requirePermission).toHaveBeenCalledWith(
        'admin-123',
        'wallet_deposit.review',
      );

      expect(select).not.toHaveBeenCalled();
    });

    it('should reject an admin without address management permission', async () => {
      requirePermission.mockRejectedValue(
        new ForbiddenException(),
      );

      await expect(
        service.changeDepositAddress(
          'admin-123',
          {
            paymentAsset: 'USDT',
            paymentNetwork: 'TRC20',
            walletAddress: 'TNewReceivingAddress123',
            reason: 'Updating receiving address.',
          },
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(requirePermission).toHaveBeenCalledWith(
        'admin-123',
        'wallet_deposit.manage_addresses',
      );

      expect(select).not.toHaveBeenCalled();
      expect(transaction).not.toHaveBeenCalled();
    });
  });
});
