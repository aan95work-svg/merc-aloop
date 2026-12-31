import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from './auth.guard.js';
import { RegistrationService } from './registration.service.js';

@Controller('auth')
export class RegistrationController {
  constructor(
    private readonly registrationService: RegistrationService,
  ) {}

  @Get('me')
  async getMyProfile(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.registrationService.getProfileStatus(
      request.user.id,
    );
  }

  @Patch('me')
  async updateMyProfile(
    @Req() request: AuthenticatedRequest,
    @Body() body: { displayName?: unknown; phone?: unknown },
  ) {
    return this.registrationService.updateMyProfile(
      request.user.id,
      body,
    );
  }

  @Post('reseller-application')
  async applyForReseller(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.registrationService.applyForReseller(
      request.user.id,
      body,
    );
  }
  @Get('admin-access')
  async getAdminAccess(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.registrationService.getAdminAccess(
      request.user.id,
    );
  }

  @Post('register')
  async register(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.registrationService.register(
      request.user.id,
      body,
    );
  }
}