/** Where a notice is in its life, from its publish and expiry times. */
export enum NoticeStatus {
  SCHEDULED = 'scheduled',
  LIVE = 'live',
  EXPIRED = 'expired',
}

export function noticeStatus(
  notice: { publishAt: Date; expiresAt: Date | null },
  now = new Date(),
): NoticeStatus {
  if (notice.expiresAt && notice.expiresAt <= now) return NoticeStatus.EXPIRED;
  return notice.publishAt > now ? NoticeStatus.SCHEDULED : NoticeStatus.LIVE;
}
