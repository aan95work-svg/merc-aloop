import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { Public } from '../auth/public.decorator.js';
import {
  ShopsService,
  type SaveShopProductInput,
  type UpdateMyShopInput,
} from './shops.service.js';

@Controller('shops')
export class ShopsController {
  constructor(private readonly shopsService: ShopsService) {}

  @Get('mine')
  getMyShop(@Req() request: AuthenticatedRequest) {
    return this.shopsService.getOrCreateMyShop(request.user.id);
  }

  @Patch('mine')
  updateMyShop(
    @Req() request: AuthenticatedRequest,
    @Body() body: UpdateMyShopInput,
  ) {
    return this.shopsService.updateMyShop(request.user.id, body);
  }

  @Get('mine/products')
  getMyShopProducts(@Req() request: AuthenticatedRequest) {
    return this.shopsService.getMyShopProducts(request.user.id);
  }

  @Patch('mine/products')
  saveMyShopProduct(
    @Req() request: AuthenticatedRequest,
    @Body() body: SaveShopProductInput,
  ) {
    return this.shopsService.saveMyShopProduct(request.user.id, body);
  }

  @Public()
  @Get('product/:productSlug/offers')
  getPublicProductOffers(@Param('productSlug') productSlug: string) {
    return this.shopsService.getPublicProductOffers(productSlug);
  }
  @Public()
  @Get(':slug')
  getPublicShop(@Param('slug') slug: string) {
    return this.shopsService.getPublicShopBySlug(slug);
  }
}