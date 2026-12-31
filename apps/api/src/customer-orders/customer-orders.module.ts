import { Module } from '@nestjs/common';

import { DatabaseModule } from '../db/database.module.js';
import { LedgerModule } from '../ledger/ledger.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { ResellerEntitlementsModule } from '../reseller-entitlements/reseller-entitlements.module.js';
import { ShopsModule } from '../shops/shops.module.js';
import { WalletModule } from '../wallet/wallet.module.js';

import { CustomerOrderQueriesService } from './customer-order-queries.service.js';
import { CustomerOrdersController } from './customer-orders.controller.js';
import { CustomerOrderProofsService } from './customer-order-proofs.service.js';
import { CustomerOrderWorkflowService } from './customer-order-workflow.service.js';
import { CustomerOrdersService } from './customer-orders.service.js';

@Module({
  imports: [
    DatabaseModule,
    PermissionsModule,
    LedgerModule,
    WalletModule,
    ResellerEntitlementsModule,
    ShopsModule,
  ],
  controllers: [CustomerOrdersController],
  providers: [
    CustomerOrdersService,
    CustomerOrderProofsService,
    CustomerOrderWorkflowService,
    CustomerOrderQueriesService,
  ],
  exports: [
    CustomerOrdersService,
    CustomerOrderWorkflowService,
    CustomerOrderQueriesService,
  ],
})
export class CustomerOrdersModule {}
