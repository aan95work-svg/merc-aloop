
import {
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import {
  permissions,
  rolePermissions,
  userPermissions,
  userRoles,
} from '../db/schema.js';

@Injectable()
export class PermissionsService {
  constructor(
    private readonly databaseService: DatabaseService,
  ) {}

  /**
   * Checks whether a user has a specific permission.
   *
   * Permission can be granted directly to the user
   * or through one of their assigned roles.
   */
  async hasPermission(
    userId: string,
    permissionKey: string,
  ): Promise<boolean> {
    const database = this.databaseService.db;

    // First check permissions assigned directly to the user.
    const [directPermission] = await database
      .select({
        id: permissions.id,
      })
      .from(userPermissions)
      .innerJoin(
        permissions,
        eq(userPermissions.permissionId, permissions.id),
      )
      .where(
        and(
          eq(userPermissions.userId, userId),
          eq(permissions.permissionKey, permissionKey),
        ),
      )
      .limit(1);

    if (directPermission) {
      return true;
    }

    // Then check permissions inherited through assigned roles.
    const [rolePermission] = await database
      .select({
        id: permissions.id,
      })
      .from(userRoles)
      .innerJoin(
        rolePermissions,
        eq(userRoles.roleId, rolePermissions.roleId),
      )
      .innerJoin(
        permissions,
        eq(rolePermissions.permissionId, permissions.id),
      )
      .where(
        and(
          eq(userRoles.userId, userId),
          eq(permissions.permissionKey, permissionKey),
        ),
      )
      .limit(1);

    return Boolean(rolePermission);
  }

  /**
   * Stops the request when the user does not have
   * the required permission.
   */
  async requirePermission(
    userId: string,
    permissionKey: string,
  ): Promise<void> {
    const allowed = await this.hasPermission(
      userId,
      permissionKey,
    );

    if (!allowed) {
      throw new ForbiddenException(
        'You do not have permission to perform this action.',
      );
    }
  }
}
