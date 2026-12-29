import { ApiProperty } from '@nestjs/swagger';
import { AUDIENCE_TYPES, type AudienceType } from '../audience';
import { Notice } from '../entities/notice.entity';
import { NoticeStatus } from '../enums/notice.enum';

export class NoticeAttachmentDto {
  fileId: string;
  name: string;
  mime: string;
  size: number;
}

/** A notice as its readers see it: not whom else it was sent to. */
export class NoticeFeedItemDto {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  publishAt: Date;
  /** Who wrote it; null when they left the school. */
  authorName: string | null;
  attachments: NoticeAttachmentDto[];
  /** The viewer has read it. */
  read: boolean;
}

export class NoticeOptionDto {
  id: string;
  name: string;
}

export class NoticeAudienceDto {
  @ApiProperty({ enum: [...AUDIENCE_TYPES], enumName: 'NoticeAudienceType' })
  type: AudienceType;
  /** Empty for the types that name nobody (`all`, `staff`…). */
  ids: string[];
}

/** A notice for the people who write and check notices. */
export class ManagedNoticeDto extends Notice {
  @ApiProperty({ enum: NoticeStatus, enumName: 'NoticeStatus' })
  status: NoticeStatus;
  authorName: string | null;
  attachments: NoticeAttachmentDto[];
  declare audience: NoticeAudienceDto;
  /**
   * The audience's roles, classes, sections, groups or people; ones that
   * no longer exist are left out.
   */
  audienceTargets: NoticeOptionDto[];
  /** The caller may change and delete it. */
  canEdit: boolean;
}

export class NoticeReaderDto {
  userId: string;
  name: string;
  readAt: Date;
}

export class NoticeRecipientDto {
  userId: string;
  name: string;
}

export class NoticeReadsDto {
  noticeId: string;
  /** People it reaches now. */
  audience: number;
  /** Of those, how many have read it. */
  read: number;
  /** Newest first. */
  readers: NoticeReaderDto[];
  unread: NoticeRecipientDto[];
}

export class NoticeSectionOptionDto extends NoticeOptionDto {
  className: string;
}

/** What the caller may address a notice to. */
export class NoticeAudienceOptionsDto {
  /** Everyone, roles, classes, people…; else only `sections`. */
  schoolWide: boolean;
  roles: NoticeOptionDto[];
  classes: NoticeOptionDto[];
  /** Of the current session. */
  sections: NoticeSectionOptionDto[];
  groups: NoticeOptionDto[];
}

export class NoticePersonDto {
  userId: string;
  name: string;
  roles: string[];
  /** The phone number's last four digits, to tell namesakes apart. */
  phoneEnding: string | null;
}

export class NoticeReachDto {
  /** People with an active account the audience includes. */
  people: number;
}

export class NoticeAttachmentLinkDto {
  /** A signed URL that works for a short time. */
  url: string;
}
