
import { Body, Controller, Get, Post, Req } from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import {
  ResellerEntitlementsService,
  type CreateEntitlementPurchaseInput,
} from './reseller-entitlements.service.js';

@Controller('entitlements')
export class ResellerEntitlementsController {
  constructor(
    private readonly resellerEntitlementsService: ResellerEntitlementsService,
  ) {}

  @Get('catalogue')
  getPurchaseCatalogue(@Req() request: AuthenticatedRequest) {
    return this.resellerEntitlementsService.getPurchaseCatalogue(
      request.user.id,
    );
  }
  @Post('purchases')
  createPurchase(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateEntitlementPurchaseInput,
  ) {
    return this.resellerEntitlementsService.createPurchase(
      request.user.id,
      body,
    );
  }

  @Get('purchases/mine')
  getMyPurchases(@Req() request: AuthenticatedRequest) {
    return this.resellerEntitlementsService.getMyPurchases(
      request.user.id,
    );
  }
}
