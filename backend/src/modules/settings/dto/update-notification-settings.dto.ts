import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsObject,
  IsOptional,
  Matches,
  ValidateNested,
} from 'class-validator';

export class UpdateChannelPreferencesDto {
  @IsBoolean() inApp?: boolean;
  @IsBoolean() email?: boolean;
  @IsBoolean() sms?: boolean;
}

export class UpdateNotificationEventsDto {
  @IsObject()
  @ValidateNested()
  @Type(() => UpdateChannelPreferencesDto)
  absent?: UpdateChannelPreferencesDto;

  @IsObject()
  @ValidateNested()
  @Type(() => UpdateChannelPreferencesDto)
  feeDue?: UpdateChannelPreferencesDto;

  @IsObject()
  @ValidateNested()
  @Type(() => UpdateChannelPreferencesDto)
  paymentReceived?: UpdateChannelPreferencesDto;

  @IsObject()
  @ValidateNested()
  @Type(() => UpdateChannelPreferencesDto)
  resultPublished?: UpdateChannelPreferencesDto;

  @IsObject()
  @ValidateNested()
  @Type(() => UpdateChannelPreferencesDto)
  noticePublished?: UpdateChannelPreferencesDto;
}

export class UpdateNotificationSettingsDto {
  @IsObject()
  @ValidateNested()
  @Type(() => UpdateNotificationEventsDto)
  events?: UpdateNotificationEventsDto;

  /** Masked sender ID for SMS (Phase 1b): 3–11 letters, digits or spaces. */
  @IsOptional()
  @Matches(/^[A-Za-z0-9 ]{3,11}$/)
  smsSenderId?: string | null;
}
