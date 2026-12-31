
import { Module } from '@nestjs/common';

import { DatabaseModule } from '../db/database.module.js';
import { LedgerModule } from '../ledger/ledger.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { WalletModule } from '../wallet/wallet.module.js';

import { WalletDepositsController } from './wallet-deposits.controller.js';
import { WalletDepositsService } from './wallet-deposits.service.js';
import { WalletDepositProofsService } from './wallet-deposit-proofs.service.js';

@Module({
  imports: [
    DatabaseModule,
    PermissionsModule,
    LedgerModule,
    WalletModule,
  ],
  controllers: [WalletDepositsController],
  providers: [
    WalletDepositsService,
    WalletDepositProofsService,
  ],
  exports: [
    WalletDepositsService,
    WalletDepositProofsService,
  ],
})
export class WalletDepositsModule {}
