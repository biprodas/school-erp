import { ApiProperty } from '@nestjs/swagger';
import {
  TIE_BREAKERS,
  type TieBreaker,
} from '~/modules/grading/engine/positions';
import { OrganizationStatus } from '~/modules/organizations/enums/organization-status.enum';
import { OrganizationType } from '~/modules/organizations/enums/organization-type.enum';
import { LOCALES, type Locale } from '~/shared/locale/locales';
import {
  DATE_FORMATS,
  SIGNER_ROLES,
  WEEKDAYS,
  type AttendanceSettings,
  type ChannelPreferences,
  type DateFormat,
  type FeesSettings,
  type HomePageFact,
  type HomePageHighlight,
  type HomePageSettings,
  type LocaleSettings,
  type NotificationEvent,
  type NotificationSettings,
  type NumberingSettings,
  type OrgSettingsValues,
  type PortalSettings,
  type ProfileSettings,
  type ReportCardSettings,
  type ResultsSettings,
  type SecuritySettings,
  type SignerRole,
  type Weekday,
} from '../settings.types';

// What the settings endpoints answer: each section of `settings.types.ts`
// as a class, so it is documented in the OpenAPI file. `implements` keeps
// the two in step.

const NUMERALS = ['bn', 'en'] as const;

export class SettingsAddressDto {
  line1: string | null;
  line2: string | null;
  area: string | null;
  district: string | null;
  postCode: string | null;
}

export class SettingsColorsDto {
  /** `#rrggbb`. */
  primary: string | null;
  secondary: string | null;
}

export class SettingsLetterheadDto {
  showLogo: boolean;
  showAddress: boolean;
  showContact: boolean;
  showEiin: boolean;
  tagline: string | null;
  footerText: string | null;
}

export class SettingsHomeFactDto implements HomePageFact {
  value: string;
  label: string;
  labelBn: string | null;
}

export class SettingsHomeHighlightDto implements HomePageHighlight {
  title: string;
  titleBn: string | null;
  body: string | null;
  bodyBn: string | null;
}

export class SettingsHomeAdmissionDto {
  open: boolean;
  note: string | null;
  noteBn: string | null;
}

export class SettingsHomePageDto implements HomePageSettings {
  enabled: boolean;
  tagline: string | null;
  taglineBn: string | null;
  heroImageFileId: string | null;
  about: string | null;
  aboutBn: string | null;
  principalMessage: string | null;
  principalMessageBn: string | null;
  principalPhotoFileId: string | null;
  facts: SettingsHomeFactDto[];
  highlights: SettingsHomeHighlightDto[];
  admission: SettingsHomeAdmissionDto;
  showContact: boolean;
  showAddress: boolean;
  showNotices: boolean;
  noticeLimit: number;
}

export class ProfileSettingsDto implements ProfileSettings {
  nameBn: string | null;
  address: SettingsAddressDto;
  phone: string | null;
  email: string | null;
  website: string | null;
  establishedYear: number | null;
  principalName: string | null;
  principalSignatureFileId: string | null;
  examControllerName: string | null;
  examControllerSignatureFileId: string | null;
  colors: SettingsColorsDto;
  letterhead: SettingsLetterheadDto;
  homePage: SettingsHomePageDto;
}

export class LocaleSettingsDto implements LocaleSettings {
  @ApiProperty({ enum: LOCALES })
  language: Locale;

  @ApiProperty({ enum: DATE_FORMATS })
  dateFormat: DateFormat;

  @ApiProperty({ enum: NUMERALS })
  numerals: 'bn' | 'en';

  /** ISO 4217. */
  currency: string;

  /** IANA zone. */
  timeZone: string;

  @ApiProperty({ enum: WEEKDAYS })
  weekStart: Weekday;

  @ApiProperty({ enum: WEEKDAYS, isArray: true })
  weekendDays: Weekday[];
}

export class NumberingSettingsDto implements NumberingSettings {
  studentId: string;
  employeeId: string;
  roll: string;
  receipt: string;
  invoice: string;
  certificate: string;
  voucher: string;
  allowManualStudentId: boolean;
}

export class PortalSettingsDto implements PortalSettings {
  studentAccounts: boolean;
  studentMinLevel: number;
  studentClassIds: string[];
}

export class ReportCardSettingsDto implements ReportCardSettings {
  @ApiProperty({ enum: NUMERALS })
  language: 'bn' | 'en';

  showPosition: boolean;
  showAttendance: boolean;
  showRemarks: boolean;
  signatures: string[];

  /** Whose uploaded signature prints above each line, by position. */
  @ApiProperty({
    type: 'array',
    items: { type: 'string', enum: [...SIGNER_ROLES], nullable: true },
  })
  signatureSigners: (SignerRole | null)[];
}

export class ResultsSettingsDto implements ResultsSettings {
  verifyStep: boolean;

  @ApiProperty({ enum: TIE_BREAKERS, isArray: true })
  tieBreakers: TieBreaker[];

  reportCard: ReportCardSettingsDto;
}

export class AttendanceSettingsDto implements AttendanceSettings {
  @ApiProperty({ enum: ['day', 'period'] })
  mode: 'day' | 'period';

  lockAfterDays: number;

  /** Local `HH:mm`. */
  cutoffTime: string | null;
}

export class FeesSettingsDto implements FeesSettings {
  billingDay: number;
  dueDay: number;
  reminderDays: number[];
  graceDays: number;
  blockResultsOnDues: boolean;
}

export class ChannelPreferencesDto implements ChannelPreferences {
  inApp: boolean;
  email: boolean;
  sms: boolean;
}

export class NotificationEventsDto implements Record<
  NotificationEvent,
  ChannelPreferences
> {
  absent: ChannelPreferencesDto;
  feeDue: ChannelPreferencesDto;
  paymentReceived: ChannelPreferencesDto;
  resultPublished: ChannelPreferencesDto;
  noticePublished: ChannelPreferencesDto;
}

export class NotificationSettingsDto implements NotificationSettings {
  events: NotificationEventsDto;
  smsSenderId: string | null;
}

export class SecuritySettingsDto implements SecuritySettings {
  sessionIdleMinutes: number | null;
}

/** The school's own fields on `organizations`. */
export class OrganizationSettingsDto {
  id: string;
  name: string;
  slug: string;

  @ApiProperty({ enum: OrganizationType })
  type: OrganizationType;

  @ApiProperty({ enum: OrganizationStatus })
  status: OrganizationStatus;

  eiin: string | null;
  listedInDirectory: boolean;
  logoFileId: string | null;
  trialEndsAt: Date | null;
  onboardingCompletedAt: Date | null;
}

/** Signed, short-lived URLs of the uploaded images; null when not set. */
export class SettingsFilesDto {
  logoUrl: string | null;
  principalSignatureUrl: string | null;
  examControllerSignatureUrl: string | null;
  homeHeroImageUrl: string | null;
  homePrincipalPhotoUrl: string | null;
}

/** `GET /settings`: every section with its defaults filled in. */
export class SchoolSettingsDto implements OrgSettingsValues {
  organization: OrganizationSettingsDto;
  profile: ProfileSettingsDto;
  locale: LocaleSettingsDto;
  numbering: NumberingSettingsDto;
  portal: PortalSettingsDto;
  results: ResultsSettingsDto;
  attendance: AttendanceSettingsDto;
  fees: FeesSettingsDto;
  notifications: NotificationSettingsDto;
  security: SecuritySettingsDto;
  files: SettingsFilesDto;
}

/** What every signed-in member may read: enough to brand and format pages. */
export class DisplaySettingsDto {
  name: string;
  nameBn: string | null;

  /** Signed, short-lived URL. */
  logoUrl: string | null;

  colors: SettingsColorsDto;
  locale: LocaleSettingsDto;
}
