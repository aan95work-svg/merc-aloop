
import 'dotenv/config';

import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  createClient,
  type User,
} from '@supabase/supabase-js';

@Injectable()
export class AuthService {
  private readonly supabase;

  constructor() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !publishableKey) {
      throw new InternalServerErrorException(
        'Supabase authentication configuration is missing.',
      );
    }

    this.supabase = createClient(
      supabaseUrl,
      publishableKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
      },
    );
  }

  async verifyAccessToken(accessToken: string): Promise<User> {
    if (!accessToken || !accessToken.trim()) {
      throw new UnauthorizedException(
        'Authentication token is required.',
      );
    }

    const { data, error } =
      await this.supabase.auth.getUser(accessToken);

    if (error || !data.user) {
      throw new UnauthorizedException(
        'Invalid or expired authentication token.',
      );
    }

    return data.user;
  }
}
