
import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { eq } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import { walletDepositRequests } from '../db/schema.js';
import { PermissionsService } from '../permissions/permissions.service.js';

const DEPOSIT_PERMISSION = 'wallet_deposit.review';
const PROOF_BUCKET = 'deposit-proofs';
const SIGNED_URL_EXPIRY_SECONDS = 120;

@Injectable()
export class WalletDepositProofsService {
  private readonly storageClient;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionsService: PermissionsService,
  ) {
    const supabaseUrl = process.env.SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !secretKey) {
      throw new InternalServerErrorException(
        'Private deposit proof storage configuration is missing.',
      );
    }

    this.storageClient = createClient(
      supabaseUrl,
      secretKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
      },
    );
  }

  async createAdminProofUrl(
    adminUserId: string,
    depositRequestId: string,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      DEPOSIT_PERMISSION,
    );

    const [request] = await this.databaseService.db
      .select({
        proofStoragePath: walletDepositRequests.proofStoragePath,
      })
      .from(walletDepositRequests)
      .where(eq(walletDepositRequests.id, depositRequestId))
      .limit(1);

    if (!request) {
      throw new NotFoundException(
        'Wallet deposit request not found.',
      );
    }

    const path = request.proofStoragePath?.trim();

    if (
      !path ||
      path.startsWith('/') ||
      path.includes('..') ||
      /^https?:\/\//i.test(path)
    ) {
      throw new NotFoundException(
        'No valid payment proof is attached to this deposit.',
      );
    }

    const { data, error } = await this.storageClient.storage
      .from(PROOF_BUCKET)
      .createSignedUrl(path, SIGNED_URL_EXPIRY_SECONDS);

    if (error || !data?.signedUrl) {
      throw new NotFoundException(
        'The payment proof could not be opened. It may be missing from private storage.',
      );
    }

    return {
      signedUrl: data.signedUrl,
      expiresIn: SIGNED_URL_EXPIRY_SECONDS,
    };
  }
}
