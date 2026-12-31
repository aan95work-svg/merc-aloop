
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import {
  adminAuditLogs,
  countries,
  profiles,
  resellerApplications,
  roles,
  userRoles,
} from '../db/schema.js';
import { PermissionsService } from '../permissions/permissions.service.js';

export type ResellerApplicationDecision = 'approved' | 'rejected';

@Injectable()
export class ResellerApplicationsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionsService: PermissionsService,
  ) {}

  async getApplications(
    adminUserId: string,
    status?: string,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'reseller_application.review',
    );

    if (
      status !== undefined &&
      !['pending', 'approved', 'rejected'].includes(status)
    ) {
      throw new BadRequestException(
        'Invalid reseller application status.',
      );
    }

    const database = this.databaseService.db;

    const query = database
      .select({
        id: resellerApplications.id,
        userId: resellerApplications.userId,
        mercaloopUid: profiles.uid,
        displayName: profiles.displayName,
        phone: profiles.phone,
        countryId: resellerApplications.countryId,
        country: countries.name,
        city: resellerApplications.city,
        businessName: resellerApplications.businessName,
        sellingExperience: resellerApplications.sellingExperience,
        applicationReason: resellerApplications.applicationReason,
        status: resellerApplications.status,
        reviewedBy: resellerApplications.reviewedBy,
        reviewedAt: resellerApplications.reviewedAt,
        reviewReason: resellerApplications.reviewReason,
        createdAt: resellerApplications.createdAt,
      })
      .from(resellerApplications)
      .innerJoin(
        profiles,
        eq(resellerApplications.userId, profiles.id),
      )
      .innerJoin(
        countries,
        eq(resellerApplications.countryId, countries.id),
      )
      .orderBy(desc(resellerApplications.createdAt));

    if (status) {
      return query.where(
        eq(
          resellerApplications.status,
          status as ResellerApplicationDecision | 'pending',
        ),
      );
    }

    return query;
  }

  async reviewApplication(
    adminUserId: string,
    applicationId: string,
    decision: ResellerApplicationDecision,
    reason: string,
  ) {
    await this.permissionsService.requirePermission(
      adminUserId,
      'reseller_application.review',
    );

    if (!this.isUuid(applicationId)) {
      throw new BadRequestException(
        'A valid application ID is required.',
      );
    }

    if (
      decision !== 'approved' &&
      decision !== 'rejected'
    ) {
      throw new BadRequestException(
        'Decision must be approved or rejected.',
      );
    }

    if (typeof reason !== 'string' || !reason.trim()) {
      throw new BadRequestException(
        'A review reason is required.',
      );
    }

    const reviewReason = reason.trim();

    if (reviewReason.length > 2000) {
      throw new BadRequestException(
        'Review reason cannot exceed 2000 characters.',
      );
    }

    const database = this.databaseService.db;

    return database.transaction(async (tx) => {
      const [application] = await tx
        .select({
          id: resellerApplications.id,
          userId: resellerApplications.userId,
          status: resellerApplications.status,
        })
        .from(resellerApplications)
        .where(eq(resellerApplications.id, applicationId))
        .limit(1);

      if (!application) {
        throw new NotFoundException(
          'Reseller application not found.',
        );
      }

      if (application.status !== 'pending') {
        throw new ConflictException(
          'This reseller application has already been reviewed.',
        );
      }

      // Only a successful approval grants reseller access.
      let resellerRoleId: string | null = null;

      if (decision === 'approved') {
        const [resellerRole] = await tx
          .select({
            id: roles.id,
          })
          .from(roles)
          .where(eq(roles.slug, 'reseller'))
          .limit(1);

        if (!resellerRole) {
          throw new NotFoundException(
            'The reseller role is not configured.',
          );
        }

        resellerRoleId = resellerRole.id;
      }

      // Update only if the application is still pending.
      // This prevents two admins from reviewing it simultaneously.
      const [updatedApplication] = await tx
        .update(resellerApplications)
        .set({
          status: decision,
          reviewedBy: adminUserId,
          reviewedAt: new Date(),
          reviewReason,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(resellerApplications.id, applicationId),
            eq(resellerApplications.status, 'pending'),
          ),
        )
        .returning({
          id: resellerApplications.id,
          userId: resellerApplications.userId,
          status: resellerApplications.status,
          reviewedBy: resellerApplications.reviewedBy,
          reviewedAt: resellerApplications.reviewedAt,
          reviewReason: resellerApplications.reviewReason,
        });

      if (!updatedApplication) {
        throw new ConflictException(
          'This application was reviewed by another administrator. Please refresh and try again.',
        );
      }

      if (decision === 'approved' && resellerRoleId) {
        await tx
          .insert(userRoles)
          .values({
            userId: application.userId,
            roleId: resellerRoleId,
            assignedBy: adminUserId,
          })
          .onConflictDoNothing();
      }

      await tx.insert(adminAuditLogs).values({
        actorUserId: adminUserId,
        action:
          decision === 'approved'
            ? 'reseller_application.approved'
            : 'reseller_application.rejected',
        targetType: 'reseller_application',
        targetId: applicationId,
        beforeData: {
          status: 'pending',
          userId: application.userId,
        },
        afterData: {
          status: decision,
          userId: application.userId,
          resellerRoleGranted: decision === 'approved',
          reviewedBy: adminUserId,
          reviewReason,
        },
        reason: reviewReason,
      });

      return {
        application: updatedApplication,
        resellerAccessGranted: decision === 'approved',
      };
    });
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    );
  }
}
