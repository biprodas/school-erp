import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { Membership } from '~/modules/memberships/entities/membership.entity';
import { MembershipStatus } from '~/modules/memberships/enums/membership-status.enum';
import {
  PlanLimitOverridesDto,
  PlanLimitsDto,
} from '~/modules/plans/dto/plan-limits.dto';
import { Organization } from '../entities/organization.entity';
import { OrganizationStatus } from '../enums/organization-status.enum';
import { OrganizationType } from '../enums/organization-type.enum';

export class DirectoryPlanDto {
  code: string;
  name: string;
}

/** A row of the school directory (`GET /organizations`, platform staff). */
export class DirectoryEntryDto {
  id: string;
  name: string;
  slug: string;

  @ApiProperty({ enum: OrganizationStatus, enumName: 'OrganizationStatus' })
  status: OrganizationStatus;

  @ApiProperty({ enum: OrganizationType, enumName: 'OrganizationType' })
  type: OrganizationType;

  /** Null means Free. */
  plan: DirectoryPlanDto | null;
  addOnModules: string[];
  limitOverrides: PlanLimitOverridesDto | null;
  trialEndsAt: Date | null;
  onboardingCompletedAt: Date | null;
  district: string | null;
  activeStudentCount: number;
  createdAt: Date;
}

/** A member of a school, as platform staff see them. */
export class OrganizationMemberDto {
  userId: string;
  name: string;
  email: string | null;
  phone: string | null;

  /** `pending` until they use their activation link. */
  @ApiProperty({ enum: MembershipStatus, enumName: 'MembershipStatus' })
  status: MembershipStatus;

  isOwner: boolean;
  /** School admin. */
  isAdmin: boolean;
}

/** `GET /organizations/:id/overview`: one school for the platform console. */
export class OrganizationOverviewDto extends DirectoryEntryDto {
  eiin: string | null;
  owner: OrganizationMemberDto | null;
  /** The trial is running, so `effectivePlanCode` may exceed the plan. */
  onTrial: boolean;
  /** The plan whose modules and limits apply now. */
  effectivePlanCode: string;
  /** Everything the school can use now, add-ons included. */
  modules: string[];
  /** The limits that apply now, overrides included; null is unlimited. */
  limits: PlanLimitsDto;
  /** What counts against each limit (`storageMb` in MB). */
  usage: OrganizationUsageDto;
}

export class OrganizationUsageDto {
  students: number;
  storageMb: number;
  users: number;
  admins: number;
}

export class FilterOrganizationMemberDto extends PaginationQueryDto {
  /** Part of the name, email or phone number. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;
}

export class OwnerActivationDto {
  orgSlug: string;
  /** Only for the owner and staff who can manage schools. */
  token?: string;
}

/** `POST /organizations`; `activation` is null for a school without an owner. */
export class CreatedOrganizationDto extends Organization {
  activation: OwnerActivationDto | null;
}

/** The new owner's membership, with their activation link's token. */
export class TransferredOwnershipDto extends Membership {
  activation: OwnerActivationDto | null;
}
