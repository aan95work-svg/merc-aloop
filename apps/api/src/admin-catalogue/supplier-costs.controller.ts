import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { SupplierCostsService } from './supplier-costs.service.js';

@Controller('admin/catalogue/supplier-costs')
export class SupplierCostsController {
  constructor(
    private readonly supplierCostsService: SupplierCostsService,
  ) {}

  @Get()
  getQuotes(
    @Req() request: AuthenticatedRequest,
    @Query('variantId') variantId: string,
  ) {
    return this.supplierCostsService.getQuotes(
      request.user.id,
      variantId,
    );
  }

  @Post()
  createQuote(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.supplierCostsService.createQuote(
      request.user.id,
      body,
    );
  }
}
