
import {
  Injectable,
} from '@nestjs/common';
import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
} from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import {
  profiles,
  roles,
  userRoles,
  customerOrders,
  walletDepositRequests
} from '../db/schema.js';
import { PermissionsService } from '../permissions/permissions.service.js';

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionsService: PermissionsService,
  ) {}

  async getDashboardSummary(adminUserId: string) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'user_directory.view',
    );

    const database = this.databaseService.db;

    const [
      totalUsersResult,
      activeResellersResult,
      pendingOrdersResult,
      pendingDepositsResult,
    ] = await Promise.all([
      database
        .select({ value: sql<number>`count(*)` })
        .from(profiles),

      database
        .select({
          value: sql<number>`count(distinct ${profiles.id})`,
        })
        .from(profiles)
        .innerJoin(userRoles, eq(userRoles.userId, profiles.id))
        .innerJoin(roles, eq(roles.id, userRoles.roleId))
        .where(
          and(
            eq(profiles.status, 'active'),
            eq(roles.slug, 'reseller'),
          ),
        ),

      database
        .select({ value: sql<number>`count(*)` })
        .from(customerOrders)
        .where(eq(customerOrders.status, 'pending_payment_review')),

      database
        .select({ value: sql<number>`count(*)` })
        .from(walletDepositRequests)
        .where(eq(walletDepositRequests.status, 'pending')),
    ]);

    return {
      totalUsers: Number(totalUsersResult[0]?.value ?? 0),
      activeResellers: Number(activeResellersResult[0]?.value ?? 0),
      pendingOrders: Number(pendingOrdersResult[0]?.value ?? 0),
      pendingDeposits: Number(pendingDepositsResult[0]?.value ?? 0),
    };
  }
  async getUsers(
    adminUserId: string,
    options: {
      search?: string;
      role?: string;
      limit?: number;
      offset?: number;
    },
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'user_directory.view',
    );

    const database = this.databaseService.db;

    const limit = Math.min(
      Math.max(options.limit ?? 50, 1),
      100,
    );

    const offset = Math.max(options.offset ?? 0, 0);

    const conditions = [];

    const search = options.search?.trim();

    if (search) {
      const pattern = `%${search}%`;

      conditions.push(
        or(
          ilike(profiles.uid, pattern),
          ilike(profiles.displayName, pattern),
          ilike(profiles.phone, pattern),
        )!,
      );
    }

    if (options.role?.trim()) {
      const matchingUsers = await database
        .select({
          userId: userRoles.userId,
        })
        .from(userRoles)
        .innerJoin(
          roles,
          eq(userRoles.roleId, roles.id),
        )
        .where(eq(roles.slug, options.role.trim()));

      const matchingIds = matchingUsers.map(
        (item) => item.userId,
      );

      if (matchingIds.length === 0) {
        return {
          users: [],
          pagination: {
            limit,
            offset,
            hasMore: false,
          },
        };
      }

      conditions.push(
        inArray(profiles.id, matchingIds),
      );
    }

    const userRows = await database
      .select({
        id: profiles.id,
        uid: profiles.uid,
        displayName: profiles.displayName,
        phone: profiles.phone,
        countryCode: profiles.countryCode,
        status: profiles.status,
        createdAt: profiles.createdAt,
        updatedAt: profiles.updatedAt,
      })
      .from(profiles)
      .where(
        conditions.length > 0
          ? and(...conditions)
          : undefined,
      )
      .orderBy(desc(profiles.createdAt))
      .limit(limit + 1)
      .offset(offset);

    const hasMore = userRows.length > limit;
    const pageRows = userRows.slice(0, limit);

    const userIds = pageRows.map((user) => user.id);

    const roleRows = userIds.length > 0
      ? await database
          .select({
            userId: userRoles.userId,
            name: roles.name,
            slug: roles.slug,
          })
          .from(userRoles)
          .innerJoin(
            roles,
            eq(userRoles.roleId, roles.id),
          )
          .where(inArray(userRoles.userId, userIds))
      : [];

    const rolesByUser = new Map<
      string,
      Array<{ name: string; slug: string }>
    >();

    for (const role of roleRows) {
      const existing = rolesByUser.get(role.userId) ?? [];

      existing.push({
        name: role.name,
        slug: role.slug,
      });

      rolesByUser.set(role.userId, existing);
    }

    return {
      users: pageRows.map((user) => ({
        ...user,
        roles: rolesByUser.get(user.id) ?? [],
      })),
      pagination: {
        limit,
        offset,
        hasMore,
      },
    };
  }
}
