import { PartialType } from '@nestjs/swagger';
import { IsDefined, IsInt, Max, Min, ValidateIf } from 'class-validator';
import type { PlanLimits } from '../plans.catalog';

const MAX_LIMIT = 1_000_000_000;

const given = (_: object, value: unknown) => value !== null;

/** What a plan allows; null is unlimited. */
export class PlanLimitsDto implements PlanLimits {
  @IsDefined()
  @ValidateIf(given)
  @IsInt()
  @Min(0)
  @Max(MAX_LIMIT)
  students: number | null;

  @IsDefined()
  @ValidateIf(given)
  @IsInt()
  @Min(0)
  @Max(MAX_LIMIT)
  storageMb: number | null;

  @IsDefined()
  @ValidateIf(given)
  @IsInt()
  @Min(0)
  @Max(MAX_LIMIT)
  users: number | null;

  @IsDefined()
  @ValidateIf(given)
  @IsInt()
  @Min(0)
  @Max(MAX_LIMIT)
  admins: number | null;
}

/** A school's own limits; a missing one follows the plan. */
export class PlanLimitOverridesDto extends PartialType(PlanLimitsDto) {}
