
import {
  Controller,
  Get,
  Query,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { AdminUsersService } from './admin-users.service.js';

@Controller('admin/users')
export class AdminUsersController {
  constructor(
    private readonly adminUsersService: AdminUsersService,
  ) {}

  @Get('dashboard-summary')
  async getDashboardSummary(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminUsersService.getDashboardSummary(
      request.user.id,
    );
  }
  @Get()
  async getUsers(
    @Req() request: AuthenticatedRequest,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.adminUsersService.getUsers(
      request.user.id,
      {
        search,
        role,
        limit: limit ? Number(limit) : undefined,
        offset: offset ? Number(offset) : undefined,
      },
    );
  }
}
