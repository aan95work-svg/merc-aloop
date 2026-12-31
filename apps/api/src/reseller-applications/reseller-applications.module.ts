
import { Module } from '@nestjs/common';

import { PermissionsModule } from '../permissions/permissions.module.js';
import { ResellerApplicationsController } from './reseller-applications.controller.js';
import { ResellerApplicationsService } from './reseller-applications.service.js';

@Module({
  imports: [PermissionsModule],
  controllers: [ResellerApplicationsController],
  providers: [ResellerApplicationsService],
  exports: [ResellerApplicationsService],
})
export class ResellerApplicationsModule {}
