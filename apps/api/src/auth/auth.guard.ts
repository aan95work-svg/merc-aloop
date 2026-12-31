
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { User } from '@supabase/supabase-js';

import { AuthService } from './auth.service.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';

export interface AuthenticatedRequest extends Request {
  user: User;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      IS_PUBLIC_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (isPublic) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    const authorization = request.headers.authorization;

    if (!authorization) {
      throw new UnauthorizedException(
        'Authentication is required.',
      );
    }

    const [scheme, token] = authorization.split(' ');

    if (
      scheme?.toLowerCase() !== 'bearer' ||
      !token ||
      authorization.split(' ').length !== 2
    ) {
      throw new UnauthorizedException(
        'A valid Bearer token is required.',
      );
    }

    request.user =
      await this.authService.verifyAccessToken(token);

    return true;
  }
}
