
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import {
  adminAuditLogs,
  financialAccounts,
  profiles,
  walletAccounts,
  walletDepositAddresses,
  walletDepositRequests,
} from '../db/schema.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import { WalletService } from '../wallet/wallet.service.js';

type DatabaseTransaction = Parameters<
  Parameters<DatabaseService['db']['transaction']>[0]
>[0];

export type WalletDepositDecision = 'approved' | 'rejected';

export type DepositAsset = 'USDT' | 'BTC' | 'ETH';

export type DepositNetwork =
  | 'TRC20'
  | 'BEP20'
  | 'BITCOIN'
  | 'ETHEREUM';

export interface CreateCryptoDepositInput {
  paymentAsset: DepositAsset;
  paymentNetwork: DepositNetwork;
  paymentAmount: string;
  paymentReference: string;
  proofStoragePath: string;
  idempotencyKey: string;
}

export interface CreateBankDepositInput {
  mercaloopUid: string;
  localAmount: string;
  localCurrency: string;
  paymentReference?: string | null;
  proofStoragePath: string;
}

export interface ReviewWalletDepositInput {
  decision: WalletDepositDecision;
  reason: string;
  exchangeRateUsdt?: string;
  approvedAmountUsdt?: string;
}

export interface ChangeDepositAddressInput {
  paymentAsset: DepositAsset;
  paymentNetwork: DepositNetwork;
  walletAddress: string;
  reason: string;
}

const DEPOSIT_CLEARING_ACCOUNT_CODE = 'DEPOSIT-CLEARING-USDT';

const DEPOSIT_PERMISSION = 'wallet_deposit.review';

const ADDRESS_PERMISSION = 'wallet_deposit.manage_addresses';

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  );
}

function decimalToUnits(
  value: string,
  decimalPlaces: number,
  maximumWholeDigits: number,
): bigint {
  const expression = new RegExp(
    `^(?:0|[1-9]\\d{0,${maximumWholeDigits - 1}})(?:\\.\\d{1,${decimalPlaces}})?$`,
  );

  if (!expression.test(value)) {
    throw new BadRequestException(
      'Invalid monetary amount or exchange rate.',
    );
  }

  const [whole, fraction = ''] = value.split('.');

  return (
    BigInt(whole) * 10n ** BigInt(decimalPlaces) +
    BigInt(fraction.padEnd(decimalPlaces, '0'))
  );
}

function unitsToDecimal(
  units: bigint,
  decimalPlaces: number,
): string {
  const scale = 10n ** BigInt(decimalPlaces);
  const whole = units / scale;

  const fraction = (units % scale)
    .toString()
    .padStart(decimalPlaces, '0')
    .replace(/0+$/, '');

  return fraction ? `${whole}.${fraction}` : whole.toString();
}

function normalizeUsdtAmount(value: string): string {
  if (typeof value !== 'string') {
    throw new BadRequestException(
      'A valid USDT amount is required.',
    );
  }

  const units = decimalToUnits(value.trim(), 8, 12);

  if (units <= 0n) {
    throw new BadRequestException(
      'USDT amount must be greater than zero.',
    );
  }

  return unitsToDecimal(units, 8);
}

function normalizeCryptoAmount(value: string): string {
  if (typeof value !== 'string') {
    throw new BadRequestException(
      'A valid payment amount is required.',
    );
  }

  const units = decimalToUnits(value.trim(), 8, 12);

  if (units <= 0n) {
    throw new BadRequestException(
      'Payment amount must be greater than zero.',
    );
  }

  return unitsToDecimal(units, 8);
}

function normalizeLocalAmount(value: string): string {
  if (typeof value !== 'string') {
    throw new BadRequestException(
      'A valid local-currency amount is required.',
    );
  }

  const units = decimalToUnits(value.trim(), 8, 12);

  if (units <= 0n) {
    throw new BadRequestException(
      'Local-currency amount must be greater than zero.',
    );
  }

  return unitsToDecimal(units, 8);
}

function normalizeExchangeRate(value: string): string {
  if (typeof value !== 'string') {
    throw new BadRequestException(
      'A valid USDT exchange rate is required.',
    );
  }

  const units = decimalToUnits(value.trim(), 12, 8);

  if (units <= 0n) {
    throw new BadRequestException(
      'Exchange rate must be greater than zero.',
    );
  }

  return unitsToDecimal(units, 12);
}

// The rate means how many units of local currency equal 1 USDT.
// Example: 92 INR = 1 USDT.
// Calculation uses integer arithmetic and rounds to 8 USDT decimals.
function calculateUsdtAmount(
  localAmount: string,
  exchangeRate: string,
): string {
  const localUnits = decimalToUnits(localAmount, 8, 12);
  const rateUnits = decimalToUnits(exchangeRate, 12, 8);

  if (rateUnits <= 0n) {
    throw new BadRequestException(
      'Exchange rate must be greater than zero.',
    );
  }

  // USDT units (8 decimals) = local currency / rate.
  // 10,000 converts the local amount's 8-decimal scale
  // and the exchange rate's 12-decimal scale correctly.
  const numerator = localUnits * 1_000_000_000_000n;

  let usdtUnits = numerator / rateUnits;
  const remainder = numerator % rateUnits;

  // Round to the nearest 8-decimal USDT unit.
  if (remainder * 2n >= rateUnits) {
    usdtUnits += 1n;
  }

  if (usdtUnits <= 0n) {
    throw new BadRequestException(
      'The calculated USDT amount must be greater than zero.',
    );
  }

  return normalizeUsdtAmount(
    unitsToDecimal(usdtUnits, 8),
  );
}

function validateProofStoragePath(value: string): string {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > 500
  ) {
    throw new BadRequestException(
      'A valid private proof storage path is required.',
    );
  }

  const path = value.trim();

  if (
    path.startsWith('/') ||
    path.includes('..') ||
    /^https?:\/\//i.test(path)
  ) {
    throw new BadRequestException(
      'Provide a private storage object path, not a public URL.',
    );
  }

  return path;
}

function validateReason(value: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new BadRequestException(
      'A review reason is required.',
    );
  }

  const reason = value.trim();

  if (reason.length > 2000) {
    throw new BadRequestException(
      'Review reason cannot exceed 2000 characters.',
    );
  }

  return reason;
}

function validateUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function createRequestNumber(): string {
  return `MLD-${Date.now()}-${randomUUID()
    .slice(0, 8)
    .toUpperCase()}`;
}

function normalizeAsset(value: string): DepositAsset {
  const asset = value?.trim().toUpperCase();

  if (
    asset !== 'USDT' &&
    asset !== 'BTC' &&
    asset !== 'ETH'
  ) {
    throw new BadRequestException(
      'Payment asset must be USDT, BTC or ETH.',
    );
  }

  return asset;
}

function normalizeNetwork(value: string): DepositNetwork {
  const network = value?.trim().toUpperCase();

  if (
    network !== 'TRC20' &&
    network !== 'BEP20' &&
    network !== 'BITCOIN' &&
    network !== 'ETHEREUM'
  ) {
    throw new BadRequestException(
      'Invalid payment network.',
    );
  }

  return network;
}

function validateAssetNetwork(
  asset: DepositAsset,
  network: DepositNetwork,
): void {
  const valid =
    (asset === 'USDT' &&
      (network === 'TRC20' || network === 'BEP20')) ||
    (asset === 'BTC' && network === 'BITCOIN') ||
    (asset === 'ETH' && network === 'ETHEREUM');

  if (!valid) {
    throw new BadRequestException(
      'The selected network does not match the payment asset.',
    );
  }
}

@Injectable()
export class WalletDepositsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionsService: PermissionsService,
    private readonly walletService: WalletService,
    private readonly ledgerService: LedgerService,
  ) {}

  // ---------------------------------------------------------------------------
  // RESELLER DEPOSIT ADDRESSES
  // ---------------------------------------------------------------------------

  async getActiveDepositAddresses() {
    return this.databaseService.db
      .select({
        id: walletDepositAddresses.id,
        paymentAsset: walletDepositAddresses.paymentAsset,
        paymentNetwork: walletDepositAddresses.paymentNetwork,
        walletAddress: walletDepositAddresses.walletAddress,
      })
      .from(walletDepositAddresses)
      .where(eq(walletDepositAddresses.isActive, true))
      .orderBy(
        walletDepositAddresses.paymentAsset,
        walletDepositAddresses.paymentNetwork,
      );
  }

  // ---------------------------------------------------------------------------
  // ADMIN RECEIVING ADDRESS MANAGEMENT
  // ---------------------------------------------------------------------------

  async changeDepositAddress(
    adminUserId: string,
    input: ChangeDepositAddressInput,
  ) {
    await this.requireAddressPermission(adminUserId);

    const paymentAsset = normalizeAsset(input.paymentAsset);
    const paymentNetwork = normalizeNetwork(input.paymentNetwork);

    validateAssetNetwork(paymentAsset, paymentNetwork);

    const walletAddress = input.walletAddress?.trim();

    if (
      !walletAddress ||
      walletAddress.length > 500
    ) {
      throw new BadRequestException(
        'A valid receiving wallet address is required.',
      );
    }

    const reason = validateReason(input.reason);

    try {
      return await this.databaseService.db.transaction(
        async (tx) => {
          const [previousAddress] = await tx
            .select()
            .from(walletDepositAddresses)
            .where(
              and(
                eq(walletDepositAddresses.paymentAsset, paymentAsset),
                eq(walletDepositAddresses.paymentNetwork, paymentNetwork),
                eq(walletDepositAddresses.isActive, true),
              ),
            )
            .limit(1);

          const changedAt = new Date();

          if (previousAddress) {
            await tx
              .update(walletDepositAddresses)
              .set({
                isActive: false,
                deactivatedAt: changedAt,
              })
              .where(
                and(
                  eq(walletDepositAddresses.id, previousAddress.id),
                  eq(walletDepositAddresses.isActive, true),
                ),
              );
          }

          const [newAddress] = await tx
            .insert(walletDepositAddresses)
            .values({
              paymentAsset,
              paymentNetwork,
              walletAddress,
              isActive: true,
              createdBy: adminUserId,
              createdAt: changedAt,
              deactivatedAt: null,
            })
            .returning();

          await tx.insert(adminAuditLogs).values({
            actorUserId: adminUserId,
            action: 'wallet_deposit.address_changed',
            targetType: 'wallet_deposit_address',
            targetId: newAddress.id,
            beforeData: previousAddress
              ? {
                  id: previousAddress.id,
                  paymentAsset: previousAddress.paymentAsset,
                  paymentNetwork: previousAddress.paymentNetwork,
                  walletAddress: previousAddress.walletAddress,
                  isActive: previousAddress.isActive,
                }
              : null,
            afterData: {
              id: newAddress.id,
              paymentAsset,
              paymentNetwork,
              walletAddress,
              isActive: true,
            },
            reason,
          });

          return newAddress;
        },
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'An active receiving address already exists for this asset and network. Please try again.',
        );
      }

      throw error;
    }
  }

  // ---------------------------------------------------------------------------
  // RESELLER CRYPTO DEPOSITS
  // ---------------------------------------------------------------------------

  async createCryptoDepositRequest(
    resellerUserId: string,
    input: CreateCryptoDepositInput,
  ) {
    if (!resellerUserId?.trim()) {
      throw new BadRequestException(
        'A valid reseller account is required.',
      );
    }

    const paymentAsset = normalizeAsset(input.paymentAsset);
    const paymentNetwork = normalizeNetwork(input.paymentNetwork);

    validateAssetNetwork(paymentAsset, paymentNetwork);

    const paymentAmount = normalizeCryptoAmount(
      input.paymentAmount,
    );

    const paymentReference = input.paymentReference?.trim();
    const idempotencyKey = input.idempotencyKey?.trim();

    const proofStoragePath = validateProofStoragePath(
      input.proofStoragePath,
    );

    if (
      !paymentReference ||
      paymentReference.length > 200
    ) {
      throw new BadRequestException(
        'A valid blockchain transaction ID is required.',
      );
    }

    if (
      !idempotencyKey ||
      idempotencyKey.length > 200
    ) {
      throw new BadRequestException(
        'A valid idempotency key is required.',
      );
    }

    const [activeAddress] = await this.databaseService.db
      .select()
      .from(walletDepositAddresses)
      .where(
        and(
          eq(walletDepositAddresses.paymentAsset, paymentAsset),
          eq(walletDepositAddresses.paymentNetwork, paymentNetwork),
          eq(walletDepositAddresses.isActive, true),
        ),
      )
      .limit(1);

    if (!activeAddress) {
      throw new NotFoundException(
        'Deposits for this payment asset and network are not currently available.',
      );
    }

    const wallet = await this.walletService.getOrCreateWallet(
      resellerUserId,
    );

    try {
      const [request] = await this.databaseService.db
        .insert(walletDepositRequests)
        .values({
          requestNumber: createRequestNumber(),
          resellerUserId,
          walletAccountId: wallet.id,
          amountUsdt: null,
          paymentMethod: 'crypto',
          paymentReference,
          paymentAsset,
          paymentAmount,
          paymentNetwork,
          receivingAddress: activeAddress.walletAddress,
          proofStoragePath,
          idempotencyKey,
          status: 'pending',
        })
        .returning();

      return request;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'This deposit request or blockchain transaction ID has already been submitted.',
        );
      }

      throw error;
    }
  }

  // ---------------------------------------------------------------------------
  // RESELLER DEPOSIT HISTORY
  // ---------------------------------------------------------------------------

  async getMyDepositRequests(resellerUserId: string) {
    return this.databaseService.db
      .select()
      .from(walletDepositRequests)
      .where(
        eq(
          walletDepositRequests.resellerUserId,
          resellerUserId,
        ),
      )
      .orderBy(desc(walletDepositRequests.createdAt));
  }

  // ---------------------------------------------------------------------------
  // ADMIN DEPOSIT REQUESTS
  // ---------------------------------------------------------------------------

  async getAdminDepositRequests(
    adminUserId: string,
    status?: string,
  ) {
    await this.requireDepositPermission(adminUserId);

    if (
      status !== undefined &&
      !['pending', 'approved', 'rejected'].includes(status)
    ) {
      throw new BadRequestException(
        'Invalid wallet deposit status.',
      );
    }

    const query = this.databaseService.db
      .select({
        id: walletDepositRequests.id,
        requestNumber: walletDepositRequests.requestNumber,
        resellerUserId: walletDepositRequests.resellerUserId,
        mercaloopUid: profiles.uid,
        displayName: profiles.displayName,
        walletAccountId: walletDepositRequests.walletAccountId,
        amountUsdt: walletDepositRequests.amountUsdt,
        paymentMethod: walletDepositRequests.paymentMethod,
        paymentReference: walletDepositRequests.paymentReference,
        paymentAsset: walletDepositRequests.paymentAsset,
        paymentAmount: walletDepositRequests.paymentAmount,
        paymentNetwork: walletDepositRequests.paymentNetwork,
        receivingAddress: walletDepositRequests.receivingAddress,
        localAmount: walletDepositRequests.localAmount,
        localCurrency: walletDepositRequests.localCurrency,
        exchangeRateUsdt: walletDepositRequests.exchangeRateUsdt,
        proofStoragePath: walletDepositRequests.proofStoragePath,
        status: walletDepositRequests.status,
        reviewedBy: walletDepositRequests.reviewedBy,
        reviewedAt: walletDepositRequests.reviewedAt,
        reviewReason: walletDepositRequests.reviewReason,
        ledgerTransactionId:
          walletDepositRequests.ledgerTransactionId,
        createdAt: walletDepositRequests.createdAt,
      })
      .from(walletDepositRequests)
      .innerJoin(
        profiles,
        eq(
          walletDepositRequests.resellerUserId,
          profiles.id,
        ),
      )
      .orderBy(desc(walletDepositRequests.createdAt));

    if (status) {
      return query.where(
        eq(
          walletDepositRequests.status,
          status as 'pending' | 'approved' | 'rejected',
        ),
      );
    }

    return query;
  }

  // ---------------------------------------------------------------------------
  // ADMIN BANK DEPOSITS
  // ---------------------------------------------------------------------------

  async createBankDeposit(
    adminUserId: string,
    input: CreateBankDepositInput,
  ) {
    await this.requireDepositPermission(adminUserId);

    const uid = input.mercaloopUid?.trim();

    if (!uid || !/^[1-9]\d{4}$/.test(uid)) {
      throw new BadRequestException(
        'Enter a valid five-digit MercaLoop UID.',
      );
    }

    const localAmount = normalizeLocalAmount(
      input.localAmount,
    );

    const localCurrency = input.localCurrency
      ?.trim()
      .toUpperCase();

    if (
      !localCurrency ||
      !/^[A-Z]{3}$/.test(localCurrency)
    ) {
      throw new BadRequestException(
        'Enter a valid three-letter local currency code.',
      );
    }

    const proofStoragePath = validateProofStoragePath(
      input.proofStoragePath,
    );

    const paymentReference =
      input.paymentReference?.trim() || null;

    if (
      paymentReference &&
      paymentReference.length > 200
    ) {
      throw new BadRequestException(
        'Payment reference cannot exceed 200 characters.',
      );
    }

    const [profile] = await this.databaseService.db
      .select({
        id: profiles.id,
        uid: profiles.uid,
      })
      .from(profiles)
      .where(eq(profiles.uid, uid))
      .limit(1);

    if (!profile) {
      throw new NotFoundException(
        'No MercaLoop account was found with this UID.',
      );
    }

    const wallet = await this.walletService.getOrCreateWallet(
      profile.id,
    );

    const requestNumber = createRequestNumber();

    try {
      return await this.databaseService.db.transaction(
        async (tx) => {
          const [request] = await tx
            .insert(walletDepositRequests)
            .values({
              requestNumber,
              resellerUserId: profile.id,
              walletAccountId: wallet.id,
              amountUsdt: null,
              paymentMethod: 'bank_transfer',
              paymentReference,
              localAmount,
              localCurrency,
              exchangeRateUsdt: null,
              proofStoragePath,
              idempotencyKey: `bank:${randomUUID()}`,
              status: 'pending',
            })
            .returning();

          await tx.insert(adminAuditLogs).values({
            actorUserId: adminUserId,
            action: 'wallet_deposit.bank_recorded',
            targetType: 'wallet_deposit_request',
            targetId: request.id,
            beforeData: null,
            afterData: {
              status: 'pending',
              requestNumber,
              mercaloopUid: profile.uid,
              resellerUserId: profile.id,
              localAmount,
              localCurrency,
              paymentReference,
              recordedBy: adminUserId,
            },
            reason: 'Bank deposit recorded for manual verification.',
          });

          return request;
        },
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'This bank payment reference has already been recorded.',
        );
      }

      throw error;
    }
  }

  // ---------------------------------------------------------------------------
  // ADMIN DEPOSIT APPROVAL AND REJECTION
  // ---------------------------------------------------------------------------

  async reviewDeposit(
    adminUserId: string,
    depositRequestId: string,
    input: ReviewWalletDepositInput,
  ) {
    await this.requireDepositPermission(adminUserId);

    if (!validateUuid(depositRequestId)) {
      throw new BadRequestException(
        'A valid deposit request ID is required.',
      );
    }

    if (
      input.decision !== 'approved' &&
      input.decision !== 'rejected'
    ) {
      throw new BadRequestException(
        'Decision must be approved or rejected.',
      );
    }

    const reviewReason = validateReason(input.reason);

    let exchangeRateUsdt: string | null = null;

    if (
      input.decision === 'approved' &&
      input.exchangeRateUsdt
    ) {
      exchangeRateUsdt = normalizeExchangeRate(
        input.exchangeRateUsdt,
      );
    }

    let approvedAmountUsdt: string | null = null;

    if (
      input.decision === 'approved' &&
      input.approvedAmountUsdt !== undefined
    ) {
      approvedAmountUsdt = normalizeUsdtAmount(
        input.approvedAmountUsdt,
      );
    }

    try {
      return await this.databaseService.db.transaction(
        async (tx) => {
          const [request] = await tx
            .select()
            .from(walletDepositRequests)
            .where(
              eq(walletDepositRequests.id, depositRequestId),
            )
            .for('update')
            .limit(1);

          if (!request) {
            throw new NotFoundException(
              'Wallet deposit request not found.',
            );
          }

          if (request.status !== 'pending') {
            throw new ConflictException(
              'This deposit request has already been reviewed.',
            );
          }

          const reviewedAt = new Date();

          if (input.decision === 'rejected') {
            const [updatedRequest] = await tx
              .update(walletDepositRequests)
              .set({
                status: 'rejected',
                reviewedBy: adminUserId,
                reviewedAt,
                reviewReason,
                updatedAt: reviewedAt,
              })
              .where(
                and(
                  eq(
                    walletDepositRequests.id,
                    depositRequestId,
                  ),
                  eq(walletDepositRequests.status, 'pending'),
                ),
              )
              .returning();

            if (!updatedRequest) {
              throw new ConflictException(
                'Another administrator has already reviewed this deposit.',
              );
            }

            await tx.insert(adminAuditLogs).values({
              actorUserId: adminUserId,
              action: 'wallet_deposit.rejected',
              targetType: 'wallet_deposit_request',
              targetId: depositRequestId,
              beforeData: {
                status: 'pending',
                amountUsdt: request.amountUsdt,
                paymentMethod: request.paymentMethod,
                paymentAsset: request.paymentAsset,
                paymentAmount: request.paymentAmount,
                paymentNetwork: request.paymentNetwork,
                paymentReference: request.paymentReference,
              },
              afterData: {
                status: 'rejected',
                reviewedBy: adminUserId,
                reviewedAt: reviewedAt.toISOString(),
                reviewReason,
              },
              reason: reviewReason,
            });

            return {
              request: updatedRequest,
              ledgerTransaction: null,
            };
          }

          let amountUsdt: string;

          if (request.paymentMethod === 'crypto') {
            if (
              request.localAmount !== null ||
              request.localCurrency !== null
            ) {
              throw new ConflictException(
                'Crypto deposit contains unexpected local-currency details.',
              );
            }

            if (exchangeRateUsdt !== null) {
              throw new BadRequestException(
                'An exchange rate must not be supplied for a crypto deposit.',
              );
            }

            if (
              !request.paymentAsset ||
              !request.paymentAmount ||
              !request.paymentNetwork ||
              !request.receivingAddress
            ) {
              throw new ConflictException(
                'Crypto deposit is missing required payment details.',
              );
            }

            if (!approvedAmountUsdt) {
              throw new BadRequestException(
                'Enter the final USDT amount to credit to the reseller wallet.',
              );
            }

            // Submitted crypto amount is never used as wallet credit.
            // Admin manually confirms the final USDT value.
            amountUsdt = approvedAmountUsdt;
          } else if (
            request.paymentMethod === 'bank_transfer'
          ) {
            if (
              !request.localAmount ||
              !request.localCurrency ||
              !exchangeRateUsdt
            ) {
              throw new BadRequestException(
                'Bank approval requires the recorded local amount, currency and USDT exchange rate.',
              );
            }

            if (approvedAmountUsdt !== null) {
              throw new BadRequestException(
                'Do not supply a manual USDT amount for bank deposits. Use the exchange rate.',
              );
            }

            amountUsdt = calculateUsdtAmount(
              request.localAmount,
              exchangeRateUsdt,
            );
          } else {
            throw new ConflictException(
              'Unsupported deposit payment method.',
            );
          }

          const [clearingAccount] = await tx
            .select()
            .from(financialAccounts)
            .where(
              eq(
                financialAccounts.code,
                DEPOSIT_CLEARING_ACCOUNT_CODE,
              ),
            )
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

          const [wallet] = await tx
            .select()
            .from(walletAccounts)
            .where(
              and(
                eq(walletAccounts.id, request.walletAccountId),
                eq(walletAccounts.userId, request.resellerUserId),
              ),
            )
            .limit(1);

          if (
            !wallet ||
            wallet.status !== 'active' ||
            wallet.currency !== 'USDT'
          ) {
            throw new ConflictException(
              'The reseller wallet is missing or inactive.',
            );
          }

          const [walletFinancialAccount] = await tx
            .select()
            .from(financialAccounts)
            .where(
              eq(
                financialAccounts.id,
                wallet.financialAccountId,
              ),
            )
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
            await this.ledgerService.createAndPostInTransaction(
              tx as DatabaseTransaction,
              {
                transactionNumber: request.requestNumber,
                transactionType: 'wallet_deposit',
                idempotencyKey: `wallet-deposit:${request.id}`,
                description: `Verified wallet deposit ${request.requestNumber}`,
                referenceType: 'wallet_deposit_request',
                referenceId: request.id,
                createdBy: adminUserId,
                entries: [
                  {
                    financialAccountId: clearingAccount.id,
                    direction: 'debit',
                    amount: amountUsdt,
                  },
                  {
                    financialAccountId:
                      walletFinancialAccount.id,
                    direction: 'credit',
                    amount: amountUsdt,
                  },
                ],
              },
            );

          const [updatedRequest] = await tx
            .update(walletDepositRequests)
            .set({
              amountUsdt,
              exchangeRateUsdt,
              status: 'approved',
              reviewedBy: adminUserId,
              reviewedAt,
              reviewReason,
              ledgerTransactionId:
                ledgerResult.transaction.id,
              updatedAt: reviewedAt,
            })
            .where(
              and(
                eq(
                  walletDepositRequests.id,
                  depositRequestId,
                ),
                eq(walletDepositRequests.status, 'pending'),
              ),
            )
            .returning();

          if (!updatedRequest) {
            throw new ConflictException(
              'Another administrator has already reviewed this deposit.',
            );
          }

          await tx.insert(adminAuditLogs).values({
            actorUserId: adminUserId,
            action: 'wallet_deposit.approved',
            targetType: 'wallet_deposit_request',
            targetId: depositRequestId,
            beforeData: {
              status: 'pending',
              amountUsdt: request.amountUsdt,
              paymentMethod: request.paymentMethod,
              paymentAsset: request.paymentAsset,
              paymentAmount: request.paymentAmount,
              paymentNetwork: request.paymentNetwork,
              receivingAddress: request.receivingAddress,
              localAmount: request.localAmount,
              localCurrency: request.localCurrency,
              exchangeRateUsdt: request.exchangeRateUsdt,
              paymentReference: request.paymentReference,
            },
            afterData: {
              status: 'approved',
              amountUsdt,
              localAmount: request.localAmount,
              localCurrency: request.localCurrency,
              exchangeRateUsdt,
              reviewedBy: adminUserId,
              reviewedAt: reviewedAt.toISOString(),
              ledgerTransactionId:
                ledgerResult.transaction.id,
              reviewReason,
            },
            reason: reviewReason,
          });

          return {
            request: updatedRequest,
            ledgerTransaction: ledgerResult.transaction,
          };
        },
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'This deposit has already been processed or its payment reference is duplicated.',
        );
      }

      throw error;
    }
  }

  // ---------------------------------------------------------------------------
  // PERMISSION CHECKS
  // ---------------------------------------------------------------------------

  private async requireDepositPermission(
    adminUserId: string,
  ): Promise<void> {
    await this.permissionsService.requirePermission(
      adminUserId,
      DEPOSIT_PERMISSION,
    );
  }

  private async requireAddressPermission(
    adminUserId: string,
  ): Promise<void> {
    await this.permissionsService.requirePermission(
      adminUserId,
      ADDRESS_PERMISSION,
    );
  }
}
