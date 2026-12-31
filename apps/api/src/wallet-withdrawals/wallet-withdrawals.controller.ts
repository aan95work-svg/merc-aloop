
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.guard.js';

import { WalletWithdrawalsService } from './wallet-withdrawals.service.js';

import type {
  ConfirmWalletWithdrawalPaymentInput,
  CreateBankWithdrawalInput,
  CreateCryptoWithdrawalInput,
  ReviewWalletWithdrawalInput,
} from './wallet-withdrawals.service.js';

@Controller('wallet/withdrawals')
export class WalletWithdrawalsController {
  constructor(
    private readonly walletWithdrawalsService: WalletWithdrawalsService,
  ) {}

  // Reseller: submit a crypto wallet withdrawal request.
  @Post('crypto')
  async createCryptoWithdrawal(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateCryptoWithdrawalInput,
  ) {
    return this.walletWithdrawalsService.createCryptoWithdrawalRequest(
      request.user.id,
      body,
    );
  }

  // Reseller: submit an international bank withdrawal request.
  @Post('bank')
  async createBankWithdrawal(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateBankWithdrawalInput,
  ) {
    return this.walletWithdrawalsService.createBankWithdrawalRequest(
      request.user.id,
      body,
    );
  }

  // Reseller: view their own withdrawal requests.
  @Get('mine')
  async getMyWithdrawalRequests(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.walletWithdrawalsService.getMyWithdrawalRequests(
      request.user.id,
    );
  }

  // Admin: view withdrawal requests.
  @Get('admin')
  async getAdminWithdrawalRequests(
    @Req() request: AuthenticatedRequest,
    @Query('status') status?: string,
  ) {
    return this.walletWithdrawalsService.getAdminWithdrawalRequests(
      request.user.id,
      status,
    );
  }

  // Admin: review, approve, reject, or place a request on hold.
  @Patch('admin/:id/review')
  async reviewWithdrawal(
    @Req() request: AuthenticatedRequest,
    @Param('id') withdrawalRequestId: string,
    @Body() body: ReviewWalletWithdrawalInput,
  ) {
    return this.walletWithdrawalsService.reviewWithdrawal(
      request.user.id,
      withdrawalRequestId,
      body,
    );
  }

  // Admin: confirm that the external crypto or bank payment was made.
  @Patch('admin/:id/complete')
  async confirmWithdrawalPayment(
    @Req() request: AuthenticatedRequest,
    @Param('id') withdrawalRequestId: string,
    @Body() body: ConfirmWalletWithdrawalPaymentInput,
  ) {
    return this.walletWithdrawalsService.confirmWithdrawalPayment(
      request.user.id,
      withdrawalRequestId,
      body,
    );
  }
}
