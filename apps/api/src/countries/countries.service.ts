
import { Injectable } from '@nestjs/common';
import { asc } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import { countries } from '../db/schema.js';

@Injectable()
export class CountriesService {
  constructor(
    private readonly database: DatabaseService,
  ) {}

  async findAll() {
    return this.database.db
      .select({
        id: countries.id,
        name: countries.name,
        iso2Code: countries.iso2Code,
        iso3Code: countries.iso3Code,
      })
      .from(countries)
      .orderBy(asc(countries.name));
  }
}
