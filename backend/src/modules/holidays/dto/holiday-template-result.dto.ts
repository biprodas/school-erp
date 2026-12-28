import { ApiProperty } from '@nestjs/swagger';
import { HolidayType } from '../enums/holiday-type.enum';

/** A moon-dependent holiday the school adds once its date is announced. */
export class HolidayTemplateItemDto {
  name: string;
  nameBn: string;
  @ApiProperty({ enum: HolidayType, enumName: 'HolidayType' })
  type: HolidayType;
}

/** What applying the Bangladesh holiday template did. */
export class HolidayTemplateResultDto {
  year: number;
  /** Holidays added. */
  created: number;
  /** Already on the calendar, left as they were. */
  skipped: number;
  /** Moon-dependent holidays the school adds once their dates are set. */
  toConfirm: HolidayTemplateItemDto[];
}
