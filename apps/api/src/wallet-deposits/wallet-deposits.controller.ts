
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
import { WalletDepositsService } from './wallet-deposits.service.js';
import { WalletDepositProofsService } from './wallet-deposit-proofs.service.js';

import type {
  ChangeDepositAddressInput,
  CreateBankDepositInput,
  CreateCryptoDepositInput,
  ReviewWalletDepositInput,
} from './wallet-deposits.service.js';

@Controller('wallet/deposits')
export class WalletDepositsController {
  constructor(
    private readonly walletDepositsService: WalletDepositsService,
    private readonly walletDepositProofsService: WalletDepositProofsService,
  ) {}

  @Get('addresses')
  async getActiveDepositAddresses() {
    return this.walletDepositsService.getActiveDepositAddresses();
  }

  @Post('crypto')
  async createCryptoDeposit(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateCryptoDepositInput,
  ) {
    return this.walletDepositsService.createCryptoDepositRequest(
      request.user.id,
      body,
    );
  }

  @Get('mine')
  async getMyDepositRequests(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.walletDepositsService.getMyDepositRequests(
      request.user.id,
    );
  }

  @Get('admin')
  async getAdminDepositRequests(
    @Req() request: AuthenticatedRequest,
    @Query('status') status?: string,
  ) {
    return this.walletDepositsService.getAdminDepositRequests(
      request.user.id,
      status,
    );
  }

  @Get('admin/:id/proof')
  async getAdminDepositProof(
    @Req() request: AuthenticatedRequest,
    @Param('id') depositRequestId: string,
  ) {
    return this.walletDepositProofsService.createAdminProofUrl(
      request.user.id,
      depositRequestId,
    );
  }

  @Post('admin/addresses')
  async changeDepositAddress(
    @Req() request: AuthenticatedRequest,
    @Body() body: ChangeDepositAddressInput,
  ) {
    return this.walletDepositsService.changeDepositAddress(
      request.user.id,
      body,
    );
  }

  @Post('admin/bank-transfer')
  async createBankDeposit(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateBankDepositInput,
  ) {
    return this.walletDepositsService.createBankDeposit(
      request.user.id,
      body,
    );
  }

  @Patch('admin/:id/review')
  async reviewDeposit(
    @Req() request: AuthenticatedRequest,
    @Param('id') depositRequestId: string,
    @Body() body: ReviewWalletDepositInput,
  ) {
    return this.walletDepositsService.reviewDeposit(
      request.user.id,
      depositRequestId,
      body,
    );
  }
}
