import { Type } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  Length,
  IsOptional,
  IsDefined,
  IsUUID,
  IsEnum,
  IsInt,
  Min,
  Max,
  IsEmail,
  IsObject,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { IsPhone } from '~/common/identity/is-phone.decorator';
import { IsSlug } from '~/shared/slug/reserved-slugs';
import { PlanCode } from '~/modules/plans/plans.catalog';
import { OrganizationType } from '../enums/organization-type.enum';

/** Who will own a new school: an email address, a phone number, or both. */
export class NewOwnerDto {
  /** Used for a new account; an existing one keeps its name. */
  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name: string;

  /** Gets the activation link. */
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsPhone()
  phone?: string;
}

export class CreateOrganizationDto {
  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @Length(3, 100)
  name: string;

  @IsDefined()
  @IsString()
  @IsSlug()
  slug: string;

  /**
   * Only honored when the caller is an admin. If provided, an OWNER
   * membership is created for this user atomically with the organization.
   */
  @IsOptional()
  @IsUUID('4')
  ownerUserId?: string;

  /**
   * Platform staff only, instead of `ownerUserId` (which wins): the account
   * with this email or phone becomes OWNER, and is made if there is none.
   */
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => NewOwnerDto)
  owner?: NewOwnerDto;

  /** Defaults to `school`. */
  @IsOptional()
  @IsEnum(OrganizationType)
  type?: OrganizationType;

  /** Defaults to `free`. */
  @IsOptional()
  @IsEnum(PlanCode)
  planCode?: PlanCode;

  /**
   * Starts the school on a trial of this many days (status `trial`, the
   * trial plan's features); without it the school is `active` on its plan.
   */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  trialDays?: number;
}
