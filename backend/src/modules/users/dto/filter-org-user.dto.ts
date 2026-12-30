import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { MembershipStatus } from '~/modules/memberships/enums/membership-status.enum';

/** `family`: only portal roles (guardians, students). `staff`: the rest. */
export enum MemberKind {
  STAFF = 'staff',
  FAMILY = 'family',
}

export class FilterOrgUserDto extends PaginationQueryDto {
  /** Part of the name, email or phone number. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsEnum(MemberKind)
  kind?: MemberKind;

  @IsOptional()
  @IsEnum(MembershipStatus)
  status?: MembershipStatus;

  /** Members that hold this role. */
  @IsOptional()
  @IsUUID()
  roleId?: string;
}
