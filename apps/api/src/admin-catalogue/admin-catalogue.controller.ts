
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { AdminCatalogueService } from './admin-catalogue.service.js';

@Controller('admin/catalogue')
export class AdminCatalogueController {
  constructor(
    private readonly catalogueService: AdminCatalogueService,
  ) {}

  @Get('categories')
  getCategories(@Req() request: AuthenticatedRequest) {
    return this.catalogueService.getCategories(request.user.id);
  }

  @Post('categories')
  createCategory(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalogueService.createCategory(request.user.id, body);
  }

  @Patch('categories/:id')
  updateCategory(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalogueService.updateCategory(
      request.user.id,
      id,
      body,
    );
  }

  @Get('brands')
  getBrands(@Req() request: AuthenticatedRequest) {
    return this.catalogueService.getBrands(request.user.id);
  }

  @Post('brands')
  createBrand(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalogueService.createBrand(request.user.id, body);
  }

  @Delete('brands/:id')
  deleteBrand(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.catalogueService.deleteBrand(request.user.id, id);
  }
  @Patch('brands/:id')
  updateBrand(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalogueService.updateBrand(
      request.user.id,
      id,
      body,
    );
  }

  @Get('products')
  getProducts(
    @Req() request: AuthenticatedRequest,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.catalogueService.getProducts(
      request.user.id,
      search,
      status,
    );
  }

  @Patch('products/:id/archive')
  archiveProduct(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.catalogueService.archiveProduct(request.user.id, id);
  }
  @Post('products')
  createProduct(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalogueService.createProduct(request.user.id, body);
  }

  @Patch('products/:id')
  updateProduct(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalogueService.updateProduct(
      request.user.id,
      id,
      body,
    );
  }

  @Post('products/:id/images')
  addProductImage(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalogueService.addProductImage(
      request.user.id,
      id,
      body,
    );
  }


  @Patch('images/:imageId/rights')
  updateProductImageRights(
    @Req() request: AuthenticatedRequest,
    @Param('imageId') imageId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalogueService.updateProductImageRights(
      request.user.id,
      imageId,
      body,
    );
  }

  @Get('products/:id/variants')
  getVariants(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.catalogueService.getVariants(request.user.id, id);
  }

  @Post('products/:id/variants')
  createVariant(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalogueService.createVariant(
      request.user.id,
      id,
      body,
    );
  }

  @Patch('variants/:id')
  updateVariant(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalogueService.updateVariant(
      request.user.id,
      id,
      body,
    );
  }

  @Get('countries')
  getCountries(@Req() request: AuthenticatedRequest) {
    return this.catalogueService.getCountries(request.user.id);
  }

  @Get('variants/:id/prices')
  getVariantPrices(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.catalogueService.getVariantPrices(
      request.user.id,
      id,
    );
  }

  @Post('variants/:id/prices')
  setCountryPrice(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalogueService.setCountryPrice(
      request.user.id,
      id,
      body,
    );
  }
}

@Controller('catalogue')
export class ResellerCatalogueController {
  constructor(
    private readonly catalogueService: AdminCatalogueService,
  ) {}

  @Get()
  getCatalogue(
    @Req() request: AuthenticatedRequest,
    @Query('countryId') countryId: string,
    @Query('search') search?: string,
  ) {
    return this.catalogueService.getResellerCatalogue(
      request.user.id,
      countryId,
      search,
    );
  }
}
