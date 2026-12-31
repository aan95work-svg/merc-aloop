
import { Controller, Get } from '@nestjs/common';

import { Public } from '../auth/public.decorator.js';
import { CountriesService } from './countries.service.js';

@Controller('countries')
export class CountriesController {
  constructor(
    private readonly countriesService: CountriesService,
  ) {}

  @Public()
  @Get()
  async findAll() {
    return this.countriesService.findAll();
  }
}
