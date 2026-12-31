import { Controller, Get, Param, Query } from '@nestjs/common';

import { Public } from '../auth/public.decorator.js';
import { PublicCatalogueService } from './public-catalogue.service.js';

@Public()
@Controller('public/catalogue')
export class PublicCatalogueController {
  constructor(
    private readonly catalogueService: PublicCatalogueService,
  ) {}

  @Get()
  getCatalogue(
    @Query('search') search?: string,
    @Query('category') category?: string,
  ) {
    return this.catalogueService.getCatalogue(search, category);
  }

  @Get(':slug')
  getProduct(@Param('slug') slug: string) {
    return this.catalogueService.getProductBySlug(slug);
  }
}
