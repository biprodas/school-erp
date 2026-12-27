import {
  IsDefined,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { IsDateOnly } from '~/common/decorators/is-date-only.decorator';

export class CreateTermDto {
  @IsDefined()
  @IsUUID('4')
  @IsNotEmpty()
  academicYearId: string;

  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  /** Inside the session's dates. */
  @IsDefined()
  @IsDateOnly()
  startDate: string;

  @IsDefined()
  @IsDateOnly()
  endDate: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}
