import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { PlatformRole } from '../enums/platform-role.enum';

/** `staff`: accounts with a platform role. Everyone when left out. */
export enum AccountKind {
  STAFF = 'staff',
}

export class FilterUserDto extends PaginationQueryDto {
  /** Part of the name, email or phone number. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsEnum(AccountKind)
  kind?: AccountKind;

  /** E.g. `support`, to list one kind of platform staff. */
  @IsOptional()
  @IsEnum(PlatformRole)
  platformRole?: PlatformRole;
}
