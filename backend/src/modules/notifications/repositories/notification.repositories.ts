import { Inject, Injectable } from '@nestjs/common';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import {
  DeliveryLog,
  Notification,
  NotificationTemplate,
} from '../entities/notification.entity';
import { DeepPartial, FindOptionsWhere } from 'typeorm';
import { Paginated } from '~/common/dto/paginated.dto';
import { DEFAULT_PAGE_SIZE } from '~/common/dto/pagination-query.dto';
import type { NotificationEvent } from '~/modules/settings/settings.types';
import { addDays } from '~/shared/dates/local-date';
import { User } from '~/modules/users/entities/user.entity';
import type {
  DeliveryChannel,
  DeliveryLogEntryDto,
  DeliveryStatus,
  FilterDeliveryLogDto,
} from '../dto/notification.dto';

@Injectable()
export class NotificationRepository extends BaseTenantRepository<Notification> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, Notification, 'Notification');
  }

  async insertMany(rows: DeepPartial<Notification>[]): Promise<void> {
    if (rows.length) await this.repo.insert(rows as never);
  }

  async markRead(where: FindOptionsWhere<Notification>): Promise<number> {
    const result = await this.repo.update(where, { readAt: new Date() });
    return result.affected ?? 0;
  }
}

@Injectable()
export class NotificationTemplateRepository extends BaseTenantRepository<NotificationTemplate> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, NotificationTemplate, 'NotificationTemplate');
  }
}

@Injectable()
export class DeliveryLogRepository extends BaseTenantRepository<DeliveryLog> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, DeliveryLog, 'DeliveryLog');
  }

  async insertMany(rows: DeepPartial<DeliveryLog>[]): Promise<DeliveryLog[]> {
    if (!rows.length) return [];
    return this.repo.save(rows.map((r) => this.repo.create(r)));
  }

  /** The communication log, newest first, with who each message went to. */
  async search(
    filter: FilterDeliveryLogDto,
    timeZone: string,
  ): Promise<Paginated<DeliveryLogEntryDto>> {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? DEFAULT_PAGE_SIZE;
    const qb = this.repo
      .createQueryBuilder('log')
      .leftJoin(User, 'recipient', 'recipient.id = log.userId')
      .addSelect('recipient.name', 'recipient_name')
      .where('log.orgId = :orgId', { orgId: this.orgId });
    const { channel, status, templateKey, from, to } = filter;
    if (channel) qb.andWhere('log.channel = :channel', { channel });
    if (status) qb.andWhere('log.status = :status', { status });
    if (templateKey) {
      qb.andWhere('log.templateKey = :templateKey', { templateKey });
    }
    if (from) {
      qb.andWhere(
        'log.createdAt >= CAST(:from AS timestamp) AT TIME ZONE :timeZone',
        { from, timeZone },
      );
    }
    if (to) {
      qb.andWhere(
        'log.createdAt < CAST(:until AS timestamp) AT TIME ZONE :timeZone',
        { until: addDays(to, 1), timeZone },
      );
    }
    const q = filter.q?.trim();
    if (q) {
      qb.andWhere(
        '(recipient.name ILIKE :q OR log.recipient ILIKE :q OR log.subject ILIKE :q)',
        { q: `%${q.replace(/[\\%_]/g, '\\$&')}%` },
      );
    }
    const total = await qb.getCount();
    const { entities, raw } = await qb
      .orderBy('log.createdAt', 'DESC')
      .addOrderBy('log.id', 'DESC')
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawAndEntities<{ recipient_name: string | null }>();
    return new Paginated(
      entities.map((log, i) => ({
        id: log.id,
        channel: log.channel as DeliveryChannel,
        status: log.status as DeliveryStatus,
        templateKey: log.templateKey as NotificationEvent,
        recipientName: raw[i].recipient_name,
        address: log.channel === 'email' ? log.recipient : null,
        subject: log.subject,
        body: log.body,
        error: log.error,
        attempts: log.attempts,
        createdAt: log.createdAt,
        sentAt: log.sentAt,
      })),
      total,
      { page, limit },
    );
  }

  async updateFields(id: string, patch: Partial<DeliveryLog>): Promise<void> {
    await this.repo.update({ id }, patch);
  }
}
