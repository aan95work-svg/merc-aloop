
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import {
  ResellerApplicationsService,
  type ResellerApplicationDecision,
} from './reseller-applications.service.js';

@Controller('admin/reseller-applications')
export class ResellerApplicationsController {
  constructor(
    private readonly resellerApplicationsService: ResellerApplicationsService,
  ) {}

  @Get()
  async getApplications(
    @Req() request: AuthenticatedRequest,
    @Query('status') status?: string,
  ) {
    return this.resellerApplicationsService.getApplications(
      request.user.id,
      status,
    );
  }

  @Patch(':id/review')
  async reviewApplication(
    @Req() request: AuthenticatedRequest,
    @Param('id') applicationId: string,
    @Body() body: unknown,
  ) {
    if (
      typeof body !== 'object' ||
      body === null ||
      Array.isArray(body)
    ) {
      throw new BadRequestException(
        'Review information must be a valid object.',
      );
    }

    const data = body as Record<string, unknown>;

    const allowedFields = ['decision', 'reason'];

    for (const field of Object.keys(data)) {
      if (!allowedFields.includes(field)) {
        throw new BadRequestException(
          `Unexpected review field: ${field}.`,
        );
      }
    }

    if (
      data.decision !== 'approved' &&
      data.decision !== 'rejected'
    ) {
      throw new BadRequestException(
        'Decision must be approved or rejected.',
      );
    }

    if (typeof data.reason !== 'string') {
      throw new BadRequestException(
        'A review reason is required.',
      );
    }

    return this.resellerApplicationsService.reviewApplication(
      request.user.id,
      applicationId,
      data.decision as ResellerApplicationDecision,
      data.reason,
    );
  }
}
