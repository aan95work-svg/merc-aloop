
import { Module } from '@nestjs/common';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AdminUsersModule } from './admin-users/admin-users.module.js';
import { AdminCatalogueModule } from './admin-catalogue/admin-catalogue.module.js';
import { AuthModule } from './auth/auth.module.js';
import { RegistrationModule } from './auth/registration.module.js';
import { CountriesModule } from './countries/countries.module.js';
import { CustomerOrdersModule } from './customer-orders/customer-orders.module.js';
import { DatabaseModule } from './db/database.module.js';
import { LedgerModule } from './ledger/ledger.module.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { PermissionsModule } from './permissions/permissions.module.js';
import { ResellerApplicationsModule } from './reseller-applications/reseller-applications.module.js';
import { ResellerEntitlementsModule } from './reseller-entitlements/reseller-entitlements.module.js';
import { ShopsModule } from './shops/shops.module.js';
import { WalletDepositsModule } from './wallet-deposits/wallet-deposits.module.js';
import { WalletModule } from './wallet/wallet.module.js';
import { WalletWithdrawalsModule } from './wallet-withdrawals/wallet-withdrawals.module.js';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    RegistrationModule,
    CountriesModule,
    PermissionsModule,
    AdminUsersModule,
    AdminCatalogueModule,
    ResellerApplicationsModule,
    LedgerModule,
    WalletModule,
    WalletDepositsModule,
    WalletWithdrawalsModule,
    ResellerEntitlementsModule,
    ShopsModule,
    CustomerOrdersModule,
    MessagingModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
