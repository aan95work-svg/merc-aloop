import {
  Body,
  Controller,
  Post,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { ProductDiscoveryService } from './product-discovery.service.js';

@Controller('admin/catalogue/discovery')
export class ProductDiscoveryController {
  constructor(
    private readonly discoveryService: ProductDiscoveryService,
  ) {}

  @Post('search')
  search(
    @Req() request: AuthenticatedRequest,
    @Body()
    body: {
      query?: unknown;
      market?: unknown;
      mode?: unknown;
    },
  ) {
    return this.discoveryService.search(
      request.user.id,
      body || {},
    );
  }
  @Post('collect')
  collect(
    @Req() request: AuthenticatedRequest,
    @Body()
    body: {
      url?: unknown;
      market?: unknown;
      sources?: unknown;
    },
  ) {
    return this.discoveryService.collect(
      request.user.id,
      body || {},
    );
  }
}
