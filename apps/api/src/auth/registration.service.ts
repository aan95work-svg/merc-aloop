import 'dotenv/config';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import {
  countries,
  profiles,
  resellerApplications,
  roles,
  userRoles,
} from '../db/schema.js';

export interface RegisterAccountInput {
  accountType: 'customer' | 'reseller';
  displayName?: string;
  phone?: string;
  countryId?: string;
  city?: string;
  businessName?: string;
  sellingExperience?: string;
  applicationReason?: string;
}

interface ValidatedRegistrationInput {
  accountType: 'customer' | 'reseller';
  displayName: string | null;
  phone: string | null;
  countryId: string | null;
  city: string | null;
  businessName: string | null;
  sellingExperience: string | null;
  applicationReason: string | null;
}

const ADMIN_ACCESS_PERMISSION_KEYS = [
  'user_directory.view',
  'reseller_application.review',
  'wallet_deposit.review',
  'wallet_deposit.manage_addresses',
  'wallet_withdrawal.review',
  'wallet_withdrawal.pay',
] as const;

@Injectable()
export class RegistrationService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionsService: PermissionsService,
  ) {}

  async updateMyProfile(
    userId: string,
    input: { displayName?: unknown; phone?: unknown },
  ) {
    if (!input || typeof input !== 'object') {
      throw new BadRequestException('Invalid profile information.');
    }

    if (typeof input.displayName !== 'string') {
      throw new BadRequestException('Full name is required.');
    }

    const displayName = input.displayName.trim();

    if (!displayName || displayName.length > 120) {
      throw new BadRequestException(
        'Full name must be between 1 and 120 characters.',
      );
    }

    if (
      input.phone !== undefined &&
      input.phone !== null &&
      typeof input.phone !== 'string'
    ) {
      throw new BadRequestException('Phone number must be text.');
    }

    const phone = String(input.phone ?? '').trim();

    if (phone.length > 40) {
      throw new BadRequestException(
        'Phone number cannot exceed 40 characters.',
      );
    }

    if (phone) {
      const digits = phone.replace(/\D/g, '');

      if (
        !/^[+0-9()\s.-]+$/.test(phone) ||
        digits.length < 7 ||
        digits.length > 20
      ) {
        throw new BadRequestException(
          'Enter a valid international phone number.',
        );
      }
    }

    const database = this.databaseService.db;

    const [profile] = await database
      .update(profiles)
      .set({
        displayName,
        phone: phone || null,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, userId))
      .returning({
        uid: profiles.uid,
        displayName: profiles.displayName,
        phone: profiles.phone,
        status: profiles.status,
        createdAt: profiles.createdAt,
      });

    if (!profile) {
      throw new BadRequestException('Your account profile was not found.');
    }

    return { success: true, profile };
  }
  async getProfileStatus(userId: string) {
    const database = this.databaseService.db;

    const [profile] = await database
      .select({
        id: profiles.id,
        uid: profiles.uid,
        displayName: profiles.displayName,
        phone: profiles.phone,
        status: profiles.status,
        createdAt: profiles.createdAt,
      })
      .from(profiles)
      .where(eq(profiles.id, userId))
      .limit(1);

    if (!profile) {
      return {
        exists: false,
        profile: null,
        roles: [],
        resellerApplication: null,
      };
    }

    const assignedRoles = await database
      .select({
        slug: roles.slug,
        name: roles.name,
      })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, userId));

    const [application] = await database
      .select({
        id: resellerApplications.id,
        status: resellerApplications.status,
        city: resellerApplications.city,
        businessName: resellerApplications.businessName,
        reviewedAt: resellerApplications.reviewedAt,
        reviewReason: resellerApplications.reviewReason,
        createdAt: resellerApplications.createdAt,
      })
      .from(resellerApplications)
      .where(eq(resellerApplications.userId, userId))
      .orderBy(desc(resellerApplications.createdAt))
      .limit(1);

    const hasResellerRole = assignedRoles.some(
      (role) => role.slug === 'reseller',
    );

    return {
      exists: true,
      profile,
      roles: assignedRoles.map((role) => role.slug),
      resellerAccess: hasResellerRole,
      resellerApplication: application ?? null,
    };
  }

  async applyForReseller(userId: string, input: unknown) {
    const source =
      typeof input === 'object' &&
      input !== null &&
      !Array.isArray(input)
        ? (input as Record<string, unknown>)
        : {};

    const validated = this.validateInput({
      accountType: 'reseller',
      displayName: source.displayName,
      phone: source.phone,
      countryId: source.countryId,
      city: source.city,
      businessName: source.businessName,
      sellingExperience: source.sellingExperience,
      applicationReason: source.applicationReason,
    });

    const database = this.databaseService.db;

    const [profile] = await database
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.id, userId))
      .limit(1);

    if (!profile) {
      throw new BadRequestException(
        'A MercaLoop customer profile is required before applying.',
      );
    }

    const assignedRoles = await database
      .select({ slug: roles.slug })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, userId));

    if (assignedRoles.some((role) => role.slug === 'reseller')) {
      throw new ConflictException(
        'This account already has reseller access.',
      );
    }

    const [country] = await database
      .select({ id: countries.id })
      .from(countries)
      .where(eq(countries.id, validated.countryId!))
      .limit(1);

    if (!country) {
      throw new BadRequestException(
        'The selected country does not exist.',
      );
    }

    try {
      const [application] = await database
        .insert(resellerApplications)
        .values({
          userId,
          countryId: validated.countryId!,
          city: validated.city!,
          businessName: validated.businessName,
          sellingExperience: validated.sellingExperience,
          applicationReason: validated.applicationReason,
        })
        .returning({
          id: resellerApplications.id,
          status: resellerApplications.status,
        });

      if (!application) {
        throw new InternalServerErrorException(
          'Could not create the reseller application.',
        );
      }

      return this.getProfileStatus(userId);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        const constraint = this.getConstraintName(error);

        if (
          constraint ===
          'reseller_applications_one_pending_per_user_idx'
        ) {
          throw new ConflictException(
            'You already have a pending reseller application.',
          );
        }

        throw new ConflictException(
          'A reseller application could not be created for this account.',
        );
      }

      throw error;
    }
  }
  async getAdminAccess(userId: string) {
    const database = this.databaseService.db;

    const [profile] = await database
      .select({
        status: profiles.status,
      })
      .from(profiles)
      .where(eq(profiles.id, userId))
      .limit(1);

    if (!profile || profile.status !== 'active') {
      return {
        isAdmin: false,
      };
    }

    const permissionResults = await Promise.all(
      ADMIN_ACCESS_PERMISSION_KEYS.map((permissionKey) =>
        this.permissionsService.hasPermission(
          userId,
          permissionKey,
        ),
      ),
    );

    return {
      isAdmin: permissionResults.some(Boolean),
    };
  }

  async register(userId: string, input: unknown) {
    const validated = this.validateInput(input);
    const database = this.databaseService.db;

    const [customerRole] = await database
      .select({
        id: roles.id,
      })
      .from(roles)
      .where(eq(roles.slug, 'customer'))
      .limit(1);

    if (!customerRole) {
      throw new InternalServerErrorException(
        'Customer role is not configured.',
      );
    }

    if (validated.accountType === 'reseller') {
      const [resellerRole] = await database
        .select({
          id: roles.id,
        })
        .from(roles)
        .where(eq(roles.slug, 'reseller'))
        .limit(1);

      if (!resellerRole) {
        throw new InternalServerErrorException(
          'Reseller role is not configured.',
        );
      }

      const [country] = await database
        .select({
          id: countries.id,
        })
        .from(countries)
        .where(eq(countries.id, validated.countryId!))
        .limit(1);

      if (!country) {
        throw new BadRequestException(
          'The selected country does not exist.',
        );
      }
    }

    // Generate a unique five-digit UID.
    // Retry only when the UID itself collides.
    for (let attempt = 0; attempt < 10; attempt++) {
      const uid = randomInt(10000, 100000).toString();

      try {
        return await database.transaction(async (tx) => {
          const [existingProfile] = await tx
            .select({
              id: profiles.id,
            })
            .from(profiles)
            .where(eq(profiles.id, userId))
            .limit(1);

          if (existingProfile) {
            throw new ConflictException(
              'A MercaLoop profile already exists for this account.',
            );
          }

          const [profile] = await tx
            .insert(profiles)
            .values({
              id: userId,
              uid,
              displayName: validated.displayName,
              phone: validated.phone,
            })
            .returning({
              id: profiles.id,
              uid: profiles.uid,
              displayName: profiles.displayName,
              phone: profiles.phone,
            });

          if (!profile) {
            throw new InternalServerErrorException(
              'Could not create the user profile.',
            );
          }

          // Every registered user receives customer access.
          await tx.insert(userRoles).values({
            userId,
            roleId: customerRole.id,
          });

          let application: {
            id: string;
            status: 'pending' | 'approved' | 'rejected';
          } | null = null;

          if (validated.accountType === 'reseller') {
            const [createdApplication] = await tx
              .insert(resellerApplications)
              .values({
                userId,
                countryId: validated.countryId!,
                city: validated.city!,
                businessName: validated.businessName,
                sellingExperience: validated.sellingExperience,
                applicationReason: validated.applicationReason,
              })
              .returning({
                id: resellerApplications.id,
                status: resellerApplications.status,
              });

            if (!createdApplication) {
              throw new InternalServerErrorException(
                'Could not create the reseller application.',
              );
            }

            application = createdApplication;
          }

          return {
            profile,
            accountType: validated.accountType,
            customerAccess: true,
            resellerAccess: false,
            resellerApplication: application,
          };
        });
      } catch (error) {
        if (this.isUniqueViolation(error)) {
          const constraint = this.getConstraintName(error);

          if (constraint === 'profiles_uid_unique') {
            continue;
          }

          if (
            constraint ===
            'reseller_applications_one_pending_per_user_idx'
          ) {
            throw new ConflictException(
              'You already have a pending reseller application.',
            );
          }

          throw new ConflictException(
            'This account has already been registered or the requested record already exists.',
          );
        }

        throw error;
      }
    }

    throw new InternalServerErrorException(
      'Could not generate a unique MercaLoop UID. Please try again.',
    );
  }

  private validateInput(input: unknown): ValidatedRegistrationInput {
    if (
      typeof input !== 'object' ||
      input === null ||
      Array.isArray(input)
    ) {
      throw new BadRequestException(
        'Registration information must be a valid object.',
      );
    }

    const data = input as Record<string, unknown>;

    const allowedFields = [
      'accountType',
      'displayName',
      'phone',
      'countryId',
      'city',
      'businessName',
      'sellingExperience',
      'applicationReason',
    ];

    for (const field of Object.keys(data)) {
      if (!allowedFields.includes(field)) {
        throw new BadRequestException(
          `Unexpected registration field: ${field}.`,
        );
      }
    }

    if (
      data.accountType !== 'customer' &&
      data.accountType !== 'reseller'
    ) {
      throw new BadRequestException(
        'Account type must be customer or reseller.',
      );
    }

    const displayName = this.readOptionalText(
      data.displayName,
      'Display name',
      150,
    );

    const phone = this.readOptionalText(
      data.phone,
      'Phone number',
      30,
    );

    const countryId = this.readOptionalText(
      data.countryId,
      'Country ID',
      36,
    );

    const city = this.readOptionalText(
      data.city,
      'City',
      150,
    );

    const businessName = this.readOptionalText(
      data.businessName,
      'Business name',
      150,
    );

    const sellingExperience = this.readOptionalText(
      data.sellingExperience,
      'Selling experience',
      2000,
    );

    const applicationReason = this.readOptionalText(
      data.applicationReason,
      'Application reason',
      2000,
    );

    if (data.accountType === 'customer') {
      if (
        countryId ||
        city ||
        businessName ||
        sellingExperience ||
        applicationReason
      ) {
        throw new BadRequestException(
          'Reseller application information cannot be submitted for a customer account.',
        );
      }

      return {
        accountType: 'customer',
        displayName,
        phone,
        countryId: null,
        city: null,
        businessName: null,
        sellingExperience: null,
        applicationReason: null,
      };
    }

    if (!countryId || !this.isUuid(countryId)) {
      throw new BadRequestException(
        'A valid country is required for reseller registration.',
      );
    }

    if (!city) {
      throw new BadRequestException(
        'City is required for reseller registration.',
      );
    }

    return {
      accountType: 'reseller',
      displayName,
      phone,
      countryId,
      city,
      businessName,
      sellingExperience,
      applicationReason,
    };
  }

  private readOptionalText(
    value: unknown,
    fieldName: string,
    maxLength: number,
  ): string | null {
    if (value === undefined || value === null) {
      return null;
    }

    if (typeof value !== 'string') {
      throw new BadRequestException(
        `${fieldName} must be text.`,
      );
    }

    const trimmed = value.trim();

    if (trimmed.length > maxLength) {
      throw new BadRequestException(
        `${fieldName} cannot exceed ${maxLength} characters.`,
      );
    }

    return trimmed || null;
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    );
  }

  private isUniqueViolation(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) {
      return false;
    }

    return 'code' in error && error.code === '23505';
  }

  private getConstraintName(
    error: unknown,
  ): string | undefined {
    if (typeof error !== 'object' || error === null) {
      return undefined;
    }

    if (
      'constraint' in error &&
      typeof error.constraint === 'string'
    ) {
      return error.constraint;
    }

    if (
      'constraint_name' in error &&
      typeof error.constraint_name === 'string'
    ) {
      return error.constraint_name;
    }

    return undefined;
  }
}