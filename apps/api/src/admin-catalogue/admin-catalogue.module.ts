import { Module } from '@nestjs/common';

import { DatabaseModule } from '../db/database.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import {
  AdminCatalogueController,
  ResellerCatalogueController,
} from './admin-catalogue.controller.js';
import { AdminCatalogueService } from './admin-catalogue.service.js';
import { CatalogueImportController } from './catalogue-import.controller.js';
import { CatalogueImportService } from './catalogue-import.service.js';
import { SupplierCostsController } from './supplier-costs.controller.js';
import { SupplierCostsService } from './supplier-costs.service.js';
import { PublicCatalogueController } from './public-catalogue.controller.js';
import { PublicCatalogueService } from './public-catalogue.service.js';
import { ProductDiscoveryController } from './product-discovery.controller.js';
import { ProductDiscoveryService } from './product-discovery.service.js';

@Module({
  imports: [DatabaseModule, PermissionsModule],
  controllers: [
    SupplierCostsController,
    AdminCatalogueController,
    ResellerCatalogueController,
    CatalogueImportController,
    PublicCatalogueController,
    ProductDiscoveryController,
  ],
  providers: [
    SupplierCostsService,
    AdminCatalogueService,
    CatalogueImportService,
    PublicCatalogueService,
    ProductDiscoveryService,
  ],
  exports: [
    AdminCatalogueService,
    CatalogueImportService,
    PublicCatalogueService,
    ProductDiscoveryService,
  ],
})
export class AdminCatalogueModule {}
