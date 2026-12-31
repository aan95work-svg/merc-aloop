
import {
  Controller,
  Get,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { WalletService } from './wallet.service.js';

@Controller('wallet')
export class WalletController {
  constructor(
    private readonly walletService: WalletService,
  ) {}

  /**
   * Returns the authenticated reseller's wallet.
   *
   * The user ID comes from the verified Supabase session,
   * never from browser-supplied input.
   */
  @Get()
  async getMyWallet(
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = request.user.id;

    // Create the wallet if this approved reseller
    // does not already have one.
    await this.walletService.getOrCreateWallet(userId);

    // Return the real balance from posted ledger entries.
    return this.walletService.getWalletBalance(userId);
  }
}
