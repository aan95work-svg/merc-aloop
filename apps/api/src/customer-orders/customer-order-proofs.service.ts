import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import { customerOrderPayments } from '../db/schema.js';
import { PermissionsService } from '../permissions/permissions.service.js';

const PROOF_BUCKET = 'deposit-proofs';
const SIGNED_URL_EXPIRY_SECONDS = 120;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const ALLOWED_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
} as const;

type AllowedMimeType = keyof typeof ALLOWED_TYPES;

@Injectable()
export class CustomerOrderProofsService {
  private readonly storageClient;

  constructor(
    private readonly database: DatabaseService,
    private readonly permissions: PermissionsService,
  ) {
    const supabaseUrl = process.env.SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !secretKey) {
      throw new InternalServerErrorException(
        'Private customer order proof storage configuration is missing.',
      );
    }

    this.storageClient = createClient(supabaseUrl, secretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
  }

  async createCustomerUploadUrl(
    customerUserId: string,
    input: { mimeType: string; fileSize: number },
  ) {
    const mimeType = input.mimeType?.trim().toLowerCase();

    if (
      !mimeType ||
      !Object.prototype.hasOwnProperty.call(ALLOWED_TYPES, mimeType)
    ) {
      throw new BadRequestException(
        'Upload a JPG, PNG, WebP image or PDF payment proof.',
      );
    }

    if (
      !Number.isInteger(input.fileSize) ||
      input.fileSize <= 0 ||
      input.fileSize > MAX_FILE_SIZE_BYTES
    ) {
      throw new BadRequestException(
        'Payment proof must be between 1 byte and 5 MB.',
      );
    }

    const extension = ALLOWED_TYPES[mimeType as AllowedMimeType];
    const path =
      `${customerUserId}/customer-orders/${randomUUID()}.${extension}`;

    const { data, error } = await this.storageClient.storage
      .from(PROOF_BUCKET)
      .createSignedUploadUrl(path);

    if (error || !data?.signedUrl || !data?.token) {
      throw new InternalServerErrorException(
        'Could not create a secure payment proof upload link.',
      );
    }

    return {
      path,
      signedUrl: data.signedUrl,
      token: data.token,
      expiresIn: SIGNED_URL_EXPIRY_SECONDS,
      bucket: PROOF_BUCKET,
    };
  }

  async verifyCustomerProof(
    customerUserId: string,
    proofStoragePath: string,
  ): Promise<void> {
    const path = proofStoragePath?.trim();

    if (
      !path ||
      path.startsWith('/') ||
      path.includes('..') ||
      /^https?:\/\//i.test(path) ||
      !path.startsWith(`${customerUserId}/customer-orders/`)
    ) {
      throw new BadRequestException(
        'The payment proof must be uploaded through your own secure upload link.',
      );
    }

    const folder = `${customerUserId}/customer-orders`;
    const filename = path.slice(folder.length + 1);

    if (!filename || filename.includes('/')) {
      throw new BadRequestException('Invalid payment proof path.');
    }

    const { data, error } = await this.storageClient.storage
      .from(PROOF_BUCKET)
      .list(folder, {
        search: filename,
        limit: 100,
      });

    if (
      error ||
      !data?.some((file) => file.name === filename)
    ) {
      throw new BadRequestException(
        'The uploaded payment proof could not be found. Please upload it again.',
      );
    }
  }
  async createAdminProofUrl(adminUserId: string, orderId: string) {
    await this.permissions.requirePermission(
      adminUserId,
      'customer_order.payment.review',
    );

    const [payment] = await this.database.db
      .select({
        proofStoragePath: customerOrderPayments.proofStoragePath,
      })
      .from(customerOrderPayments)
      .where(eq(customerOrderPayments.orderId, orderId))
      .limit(1);

    if (!payment) {
      throw new NotFoundException(
        'Customer order payment proof was not found.',
      );
    }

    const path = payment.proofStoragePath?.trim();

    if (
      !path ||
      path.startsWith('/') ||
      path.includes('..') ||
      /^https?:\/\//i.test(path) ||
      !path.startsWith('/')
    ) {
      if (
        !path ||
        path.startsWith('/') ||
        path.includes('..') ||
        /^https?:\/\//i.test(path)
      ) {
        throw new NotFoundException(
          'No valid payment proof is attached to this order.',
        );
      }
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