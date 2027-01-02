import { PartialType, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ALL_PLAN_MODULES } from '../plans.catalog';
import { PlanLimitsDto } from './plan-limits.dto';

/** Poisha; far above any price, and safe as a JS number. */
const MAX_PRICE = 100_000_000_000;

/** A plan of the catalog (`GET /platform/plans`). */
export class PlanDto {
  id: string;
  /** `free`, `basic`, `standard` or `premium`; fixed. */
  code: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  /** Per active student per month, in minor units (poisha). */
  @IsInt()
  @Min(0)
  @Max(MAX_PRICE)
  pricePerStudent: number;

  /** Minimum monthly fee, in minor units. */
  @IsInt()
  @Min(0)
  @Max(MAX_PRICE)
  minFee: number;

  currency: string;

  /** Module keys (`PLAN_MODULES`). */
  @IsArray()
  @ArrayUnique()
  @IsIn(ALL_PLAN_MODULES, { each: true })
  modules: string[];

  @IsObject()
  @ValidateNested()
  @Type(() => PlanLimitsDto)
  limits: PlanLimitsDto;

  /** Schools on the plan (Free counts the ones without a plan). */
  schoolCount: number;
}

export class PlanCatalogDto {
  plans: PlanDto[];
  /** Every module there is. */
  modules: string[];
  /** Modules a school may buy on top of its plan. */
  addOnModules: string[];
}

/** `PATCH /platform/plans/:code`: only the fields given change. */
export class UpdatePlanDto extends PartialType(
  PickType(PlanDto, [
    'name',
    'pricePerStudent',
    'minFee',
    'modules',
    'limits',
  ] as const),
) {}
