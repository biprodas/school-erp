import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryFailedError } from 'typeorm';
import type { DomainsConfig } from '~/config';
import { generateToken } from '~/common/tokens/secure-token.util';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { tenantDomainCache } from '~/tenancy/tenant-slug.cache';
import { AUDIT_ACTIONS, type AuditAction } from '~/modules/audit/audit-actions';
import { AuditService } from '~/modules/audit/services/audit.service';
import { AddDomainDto } from '../dto/add-domain.dto';
import { CheckedDomainDto, DomainDto } from '../dto/domain.dto';
import { OrganizationDomain } from '../entities/organization-domain.entity';
import {
  DomainStatus,
  RESOLVABLE_DOMAIN_STATUSES,
} from '../enums/domain-status.enum';
import { OrganizationDomainRepository } from '../repositories/organization-domain.repository';
import { DomainDnsService } from './domain-dns.service';
import { PENDING_CHECK_WINDOW_MS } from './domain-check.scheduler';
import { applyDnsCheck } from './domain-lifecycle';
import { normalizeHostname } from './organization.service';

/**
 * A school's own custom domains (Settings → Domain): add a host, show the DNS
 * records to create, verify them on demand, choose the primary domain and
 * remove domains. The periodic re-check lives in `DomainCheckScheduler`.
 */
@Injectable()
export class OrganizationDomainService {
  private readonly config: DomainsConfig;

  constructor(
    private readonly domainRepo: OrganizationDomainRepository,
    private readonly dns: DomainDnsService,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.config = config.getOrThrow<DomainsConfig>('domains');
  }

  async list(): Promise<DomainDto[]> {
    const domains = await this.domainRepo.findAllOrdered();
    return domains.map((d) => this.view(d));
  }

  async add(dto: AddDomainDto): Promise<DomainDto> {
    const hostname = normalizeHostname(dto.hostname);
    const root = this.config.rootDomain;
    if (hostname === root || hostname.endsWith(`.${root}`)) {
      throw new BadRequestException({
        message: `Addresses under ${root} are provided automatically`,
        code: 'DOMAIN_RESERVED',
      });
    }
    // An apex can't hold a CNAME, and is usually the school's website.
    if (hostname.split('.').length < 3) {
      throw new BadRequestException({
        message: 'Use a name under your domain, such as erp.myschool.edu.bd',
        code: 'DOMAIN_IS_APEX',
      });
    }
    if ((await this.domainRepo.count()) >= this.config.maxPerOrg) {
      throw new BadRequestException({
        message: `A school can have at most ${this.config.maxPerOrg} custom domains`,
        code: 'DOMAIN_LIMIT_REACHED',
      });
    }
    if (await this.domainRepo.findByHostname(hostname)) {
      throw new ConflictException({
        message: 'This domain has already been added',
        code: 'DOMAIN_EXISTS',
      });
    }

    try {
      return await this.ds.runInTransaction(async () => {
        const domain = await this.domainRepo.saveNew({
          hostname,
          verificationToken: generateToken(),
        });
        await this.record(AUDIT_ACTIONS.DOMAIN_ADDED, domain);
        return this.view(domain);
      });
    } catch (err) {
      // Unique across all schools; another school's row is invisible here.
      if (isUniqueViolation(err)) {
        throw new ConflictException({
          message: 'This domain is already in use by another school',
          code: 'DOMAIN_TAKEN',
        });
      }
      throw err;
    }
  }

  /** Checks the DNS records now; a passing check verifies the domain. */
  async verify(id: string): Promise<CheckedDomainDto> {
    const domain = await this.domainRepo.findByIdOrFail(id);
    const check = await this.dns.check(
      domain.hostname,
      domain.verificationToken,
    );
    if (applyDnsCheck(domain, check, new Date())) {
      tenantDomainCache.invalidate(domain.hostname);
    }
    await this.domainRepo.save(domain);
    return { ...this.view(domain), check };
  }

  /** Makes a verified domain the school's primary (canonical) domain. */
  async setPrimary(id: string): Promise<DomainDto> {
    const domain = await this.domainRepo.findByIdOrFail(id);
    if (!isResolvable(domain.status)) {
      throw new BadRequestException({
        message: 'Verify the domain before making it primary',
        code: 'DOMAIN_NOT_VERIFIED',
      });
    }
    if (domain.isPrimary) return this.view(domain);

    return this.ds.runInTransaction(async () => {
      await this.domainRepo.clearPrimary();
      domain.isPrimary = true;
      const saved = await this.domainRepo.save(domain);
      await this.record(AUDIT_ACTIONS.DOMAIN_PRIMARY_SET, domain);
      return this.view(saved);
    });
  }

  /** The school's subdomain stops sending visitors to this domain. */
  async unsetPrimary(id: string): Promise<DomainDto> {
    const domain = await this.domainRepo.findByIdOrFail(id);
    if (!domain.isPrimary) return this.view(domain);
    return this.ds.runInTransaction(async () => {
      domain.isPrimary = false;
      const saved = await this.domainRepo.save(domain);
      await this.record(AUDIT_ACTIONS.DOMAIN_PRIMARY_CLEARED, domain);
      return this.view(saved);
    });
  }

  async remove(id: string): Promise<void> {
    const domain = await this.domainRepo.findByIdOrFail(id);
    await this.ds.runInTransaction(async () => {
      await this.domainRepo.deleteById(id);
      await this.audit.record({
        action: AUDIT_ACTIONS.DOMAIN_REMOVED,
        entityType: 'domain',
        entityId: id,
        before: { name: domain.hostname },
      });
    });
    tenantDomainCache.invalidate(domain.hostname);
  }

  private record(action: AuditAction, domain: OrganizationDomain) {
    return this.audit.record({
      action,
      entityType: 'domain',
      entityId: domain.id,
      after: { name: domain.hostname },
    });
  }

  private view(domain: OrganizationDomain): DomainDto {
    return {
      id: domain.id,
      hostname: domain.hostname,
      isPrimary: domain.isPrimary,
      status: domain.status,
      autoCheckUntil: new Date(
        domain.createdAt.getTime() + PENDING_CHECK_WINDOW_MS,
      ),
      verifiedAt: domain.verifiedAt,
      lastCheckedAt: domain.lastCheckedAt,
      dnsFailingSince: domain.dnsFailingSince,
      dnsRecords: this.dns.records(domain.hostname, domain.verificationToken),
    };
  }
}

function isResolvable(status: DomainStatus): boolean {
  return (RESOLVABLE_DOMAIN_STATUSES as readonly DomainStatus[]).includes(
    status,
  );
}

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof QueryFailedError &&
    (err.driverError as { code?: string } | undefined)?.code === '23505'
  );
}
