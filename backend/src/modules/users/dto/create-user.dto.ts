import {
  IsDefined,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { User } from '../entities/user.entity';
import { PlatformRole } from '../enums/platform-role.enum';
import { UserStatus } from '../enums/user-status.enum';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  @IsDefined()
  name: string;

  @IsEmail()
  @IsNotEmpty()
  @IsDefined()
  email: string;

  /** Left out, a temporary one is made and comes back once. */
  @IsOptional()
  @IsString()
  @MinLength(6)
  password?: string;

  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  /** What they may do in the platform console; `user` (none) by default. */
  @IsOptional()
  @IsEnum(PlatformRole)
  platformRole?: PlatformRole;
}

export class CreatedUserDto extends User {
  /** The password made for them, shown only now; null when one was given. */
  temporaryPassword: string | null;
}
