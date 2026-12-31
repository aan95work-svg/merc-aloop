
import { Module } from '@nestjs/common';

import { DatabaseModule } from '../db/database.module.js';
import { LedgerModule } from '../ledger/ledger.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { WalletModule } from '../wallet/wallet.module.js';

import { WalletWithdrawalsController } from './wallet-withdrawals.controller.js';
import { WalletWithdrawalsService } from './wallet-withdrawals.service.js';

@Module({
  imports: [
    DatabaseModule,
    PermissionsModule,
    LedgerModule,
    WalletModule,
  ],
  controllers: [WalletWithdrawalsController],
  providers: [WalletWithdrawalsService],
  exports: [WalletWithdrawalsService],
})
export class WalletWithdrawalsModule {}
