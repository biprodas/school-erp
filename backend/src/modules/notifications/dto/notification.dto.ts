import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsDateOnly } from '~/common/decorators/is-date-only.decorator';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import {
  NOTIFICATION_EVENTS,
  type NotificationEvent,
} from '~/modules/settings/settings.types';
import { LOCALES, type Locale } from '~/shared/locale/locales';
import type { TemplateChannel } from '../notification-templates';

// `Type(() => Boolean)` would read "false" as true.
const toBoolean = ({ value }: { value: unknown }): unknown => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
};

export class FilterNotificationDto extends PaginationQueryDto {
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  unreadOnly?: boolean;
}

export class UnreadCountDto {
  unread: number;
}

export class ReadAllDto {
  /** How many were unread. */
  updated: number;
}

const TEMPLATE_CHANNELS = ['inApp', 'email'] as const;

/** One notification's text on one channel in one language. */
export class NotificationTemplateDto {
  /** The school's own wording; null while the default is used. */
  id: string | null;

  @ApiProperty({ enum: NOTIFICATION_EVENTS })
  key: NotificationEvent;

  @ApiProperty({ enum: TEMPLATE_CHANNELS })
  channel: TemplateChannel;

  @ApiProperty({ enum: LOCALES })
  locale: Locale;

  subject: string;
  body: string;
  defaultSubject: string;
  defaultBody: string;

  /** The `{name}` placeholders it may use. */
  variables: string[];

  /** Whether the school's settings send it on this channel. */
  enabled: boolean;

  /** True while nothing sends it yet (absence alerts, Phase 1b). */
  upcoming: boolean;
}

export class SaveTemplateDto {
  @IsDefined()
  @IsIn(NOTIFICATION_EVENTS)
  @ApiProperty({ enum: NOTIFICATION_EVENTS })
  key: NotificationEvent;

  @IsDefined()
  @IsIn(TEMPLATE_CHANNELS)
  @ApiProperty({ enum: TEMPLATE_CHANNELS })
  channel: TemplateChannel;

  @IsDefined()
  @IsIn(LOCALES)
  @ApiProperty({ enum: LOCALES })
  locale: Locale;

  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  subject: string;

  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  body: string;
}

const DELIVERY_CHANNELS = ['in_app', 'email'] as const;
const DELIVERY_STATUSES = ['queued', 'sent', 'failed'] as const;
export type DeliveryChannel = (typeof DELIVERY_CHANNELS)[number];
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

/** One message to one person on one channel. */
export class DeliveryLogEntryDto {
  id: string;

  @ApiProperty({ enum: DELIVERY_CHANNELS })
  channel: DeliveryChannel;

  @ApiProperty({ enum: DELIVERY_STATUSES })
  status: DeliveryStatus;

  @ApiProperty({ enum: NOTIFICATION_EVENTS })
  templateKey: NotificationEvent;

  /** Null when the account no longer exists. */
  recipientName: string | null;

  /** Where an email went; null in the app. */
  address: string | null;

  subject: string;

  /** Null for in-app messages from before their text was kept. */
  body: string | null;

  /** Why the last try failed; a queued message is tried again. */
  error: string | null;

  attempts: number;
  createdAt: Date;
  sentAt: Date | null;
}

export class FilterDeliveryLogDto extends PaginationQueryDto {
  /** Part of the recipient's name or address, or of the subject. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(DELIVERY_CHANNELS)
  @ApiProperty({ enum: DELIVERY_CHANNELS, required: false })
  channel?: DeliveryChannel;

  @IsOptional()
  @IsIn(DELIVERY_STATUSES)
  @ApiProperty({ enum: DELIVERY_STATUSES, required: false })
  status?: DeliveryStatus;

  @IsOptional()
  @IsIn(NOTIFICATION_EVENTS)
  @ApiProperty({ enum: NOTIFICATION_EVENTS, required: false })
  templateKey?: NotificationEvent;

  /** First and last day, in the school's time zone. */
  @IsOptional()
  @IsDateOnly()
  from?: string;

  @IsOptional()
  @IsDateOnly()
  to?: string;
}
