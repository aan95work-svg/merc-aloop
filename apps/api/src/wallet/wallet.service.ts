
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import {
  financialAccounts,
  ledgerEntries,
  ledgerTransactions,
  profiles,
  roles,
  userRoles,
  walletAccounts,
} from '../db/schema.js';

@Injectable()
export class WalletService {
  constructor(private readonly database: DatabaseService) {}

  /**
   * Creates one USDT wallet and its linked liability account
   * for an authorized reseller.
   *
   * userId must come from a trusted, authenticated server context.
   */
  async getOrCreateWallet(userId: string) {
    if (!userId?.trim()) {
      throw new ForbiddenException('A valid user is required.');
    }

    return this.database.db.transaction(async (tx) => {
      const [profile] = await tx
        .select({ id: profiles.id })
        .from(profiles)
        .where(eq(profiles.id, userId))
        .limit(1);

      if (!profile) {
        throw new NotFoundException('User profile was not found.');
      }

      const [resellerRole] = await tx
        .select({ roleId: roles.id })
        .from(userRoles)
        .innerJoin(
          roles,
          eq(userRoles.roleId, roles.id),
        )
        .where(
          and(
            eq(userRoles.userId, profile.id),
            eq(roles.slug, 'reseller'),
          ),
        )
        .limit(1);

      if (!resellerRole) {
        throw new ForbiddenException(
          'Only users assigned the reseller role can create a reseller wallet.',
        );
      }

      // Deterministic account code prevents duplicate accounts
      // when concurrent requests create the same user's wallet.
      const accountCode = `WALLET-${userId}`;

      await tx
        .insert(financialAccounts)
        .values({
          code: accountCode,
          name: `Reseller wallet liability (${userId})`,
          accountType: 'liability',
          currency: 'USDT',
          isSystemAccount: false,
          isActive: true,
        })
        .onConflictDoNothing({
          target: financialAccounts.code,
        });

      const [account] = await tx
        .select()
        .from(financialAccounts)
        .where(eq(financialAccounts.code, accountCode))
        .limit(1);

      if (!account) {
        throw new ConflictException(
          'The reseller wallet financial account could not be created.',
        );
      }

      if (
        account.accountType !== 'liability' ||
        account.currency !== 'USDT' ||
        account.isSystemAccount ||
        !account.isActive
      ) {
        throw new ConflictException(
          'The existing wallet financial account has an invalid configuration.',
        );
      }

      await tx
        .insert(walletAccounts)
        .values({
          userId: profile.id,
          financialAccountId: account.id,
          currency: 'USDT',
          status: 'active',
        })
        .onConflictDoNothing({
          target: walletAccounts.userId,
        });

      const [wallet] = await tx
        .select()
        .from(walletAccounts)
        .where(eq(walletAccounts.userId, profile.id))
        .limit(1);

      if (!wallet || wallet.financialAccountId !== account.id) {
        throw new ConflictException(
          'The reseller already has a wallet with a different financial account.',
        );
      }

      return wallet;
    });
  }

  /**
   * Calculates the wallet balance from posted ledger entries.
   * Liability account credits increase the wallet balance;
   * debits decrease it.
   *
   * Frozen and closed wallets remain readable.
   */
  async getWalletBalance(userId: string) {
    if (!userId?.trim()) {
      throw new ForbiddenException('A valid user is required.');
    }

    const [resellerRole] = await this.database.db
      .select({ roleId: roles.id })
      .from(userRoles)
      .innerJoin(
        roles,
        eq(userRoles.roleId, roles.id),
      )
      .where(
        and(
          eq(userRoles.userId, userId),
          eq(roles.slug, 'reseller'),
        ),
      )
      .limit(1);

    if (!resellerRole) {
      throw new ForbiddenException(
        'Only users assigned the reseller role can access a reseller wallet.',
      );
    }

    const [wallet] = await this.database.db
      .select()
      .from(walletAccounts)
      .where(eq(walletAccounts.userId, userId))
      .limit(1);

    if (!wallet) {
      throw new NotFoundException('Wallet was not found.');
    }

    const [result] = await this.database.db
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
        eq(
          ledgerEntries.transactionId,
          ledgerTransactions.id,
        ),
      )
      .where(
        and(
          eq(
            ledgerEntries.financialAccountId,
            wallet.financialAccountId,
          ),
          eq(ledgerTransactions.status, 'posted'),
          eq(ledgerEntries.currency, 'USDT'),
        ),
      );

    return {
      walletId: wallet.id,
      userId: wallet.userId,
      currency: wallet.currency,
      status: wallet.status,
      balance: result?.balance ?? '0',
    };
  }
}
