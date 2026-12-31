import { Module } from '@nestjs/common';

import { DatabaseModule } from '../db/database.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';

import { MessagingController } from './messaging.controller.js';
import { MessagingService } from './messaging.service.js';

@Module({
  imports: [
    DatabaseModule,
    PermissionsModule,
  ],
  controllers: [MessagingController],
  providers: [MessagingService],
  exports: [MessagingService],
})
export class MessagingModule {}