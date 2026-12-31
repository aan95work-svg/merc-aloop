
import { Module } from '@nestjs/common';

import { DatabaseModule } from '../db/database.module.js';
import { LedgerModule } from '../ledger/ledger.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { ResellerEntitlementsController } from './reseller-entitlements.controller.js';
import { ResellerEntitlementsService } from './reseller-entitlements.service.js';

@Module({
  imports: [DatabaseModule, LedgerModule, WalletModule],
  controllers: [ResellerEntitlementsController],
  providers: [ResellerEntitlementsService],
  exports: [ResellerEntitlementsService],
})
export class ResellerEntitlementsModule {}
