import { ApiProperty } from '@nestjs/swagger';
import { DomainStatus } from '../enums/domain-status.enum';

/** A DNS record the school creates at its DNS provider. */
export class DnsRecordDto {
  @ApiProperty({ enum: ['CNAME', 'TXT'] })
  type: 'CNAME' | 'TXT';

  name: string;
  value: string;
}

/** One of the school's custom domains (Settings → Domains). */
export class DomainDto {
  id: string;
  hostname: string;

  /** The school's own subdomain sends visitors here. */
  isPrimary: boolean;

  @ApiProperty({ enum: DomainStatus, enumName: 'DomainStatus' })
  status: DomainStatus;

  /** Checked on its own until then while pending (72 hours). */
  autoCheckUntil: Date;

  verifiedAt: Date | null;
  lastCheckedAt: Date | null;

  /** When a working domain's records stopped being found. */
  dnsFailingSince: Date | null;

  dnsRecords: DnsRecordDto[];
}

/** Which of the two records the check just found. */
export class DnsCheckDto {
  cname: boolean;
  txt: boolean;
}

export class CheckedDomainDto extends DomainDto {
  check: DnsCheckDto;
}
