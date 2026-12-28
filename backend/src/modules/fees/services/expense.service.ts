import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Between, FindOptionsWhere, IsNull, Not } from 'typeorm';
import { Paginated } from '~/common/dto/paginated.dto';
import { RequestContext } from '~/shared/request-context/request-context.service';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { AUDIT_ACTIONS } from '~/modules/audit/audit-actions';
import { AuditService } from '~/modules/audit/services/audit.service';
import { FileService, type IncomingFile } from '~/modules/files/file.service';
import { NumberingService } from '~/modules/numbering/numbering.service';
import { patternScope } from '~/modules/numbering/numbering-pattern';
import { SettingsService } from '~/modules/settings/services/settings.service';
import { ExpenseDetailDto, ExpenseListItemDto } from '../dto/ledger-view.dto';
import {
  CreateExpenseCategoryDto,
  CreateExpenseDto,
  ExpenseStatusFilter,
  FilterExpenseDto,
  UpdateExpenseCategoryDto,
} from '../dto/report.dto';
import type { Expense, ExpenseCategory } from '../entities/ledger.entity';
import { LedgerDirection } from '../enums/fee.enum';
import {
  ExpenseCategoryRepository,
  ExpenseRepository,
} from '../repositories/fee.repositories';
import { LedgerService } from './ledger.service';
import { StoredFileDto } from '~/common/dto/stored-file.dto';

/**
 * Expenses (PRD 6.10 "income and expense ledger"): categories and paid
 * vouchers with attachments. A voucher is never edited; voiding it keeps
 * it and writes a reversing ledger entry.
 */
@Injectable()
export class ExpenseService {
  constructor(
    private readonly categoryRepo: ExpenseCategoryRepository,
    private readonly expenseRepo: ExpenseRepository,
    private readonly ledger: LedgerService,
    private readonly files: FileService,
    private readonly numbering: NumberingService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly context: RequestContext,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  categories(): Promise<ExpenseCategory[]> {
    return this.categoryRepo.find({ order: { name: 'ASC' } });
  }

  async createCategory(
    dto: CreateExpenseCategoryDto,
  ): Promise<ExpenseCategory> {
    await this.assertNameFree(dto.name);
    return this.categoryRepo.saveNew({ name: dto.name, isActive: true });
  }

  /** Renames or retires a category; vouchers keep theirs. */
  async updateCategory(
    id: string,
    dto: UpdateExpenseCategoryDto,
  ): Promise<ExpenseCategory> {
    const category = await this.categoryRepo.findByIdOrFail(id);
    if (dto.name !== undefined && dto.name !== category.name) {
      await this.assertNameFree(dto.name);
    }
    await this.categoryRepo.updateById(id, {
      name: dto.name,
      isActive: dto.isActive,
    });
    return this.categoryRepo.findByIdOrFail(id);
  }

  private async assertNameFree(name: string) {
    if (await this.categoryRepo.findOne({ where: { name } })) {
      throw new ConflictException({
        message: `A category is already called "${name}"`,
        code: 'EXPENSE_CATEGORY_EXISTS',
      });
    }
  }

  /** Vouchers newest first, with who recorded and voided them. */
  async findFiltered(
    filter: FilterExpenseDto,
  ): Promise<Paginated<ExpenseListItemDto>> {
    const where: FindOptionsWhere<Expense> = {};
    if (filter.categoryId) where.categoryId = filter.categoryId;
    if (filter.paidFrom) where.paidFrom = filter.paidFrom;
    if (filter.status === ExpenseStatusFilter.ACTIVE) where.voidedAt = IsNull();
    if (filter.status === ExpenseStatusFilter.VOIDED) {
      where.voidedAt = Not(IsNull());
    }
    if (filter.from || filter.to) {
      where.date = Between(
        filter.from ?? '0001-01-01',
        filter.to ?? '9999-12-31',
      );
    }
    const found = await this.expenseRepo.findPage(
      {
        where,
        relations: { category: true },
        order: { date: 'DESC', voucherNo: 'DESC' },
      },
      filter,
    );
    return new Paginated(
      await this.withNames(found.items),
      found.meta.total,
      found.meta,
    );
  }

  /** One voucher, with download links for its attachments. */
  async findOne(id: string): Promise<ExpenseDetailDto> {
    const expense = await this.expenseRepo.findOne({
      where: { id },
      relations: { category: true },
    });
    if (!expense) throw new NotFoundException(`Expense "${id}" not found`);
    const [named] = await this.withNames([expense]);
    const attachments = await Promise.all(
      expense.attachmentFileIds.map(async (fileId) => {
        const file = await this.files.findById(fileId);
        return {
          fileId,
          name: file.originalName,
          mime: file.mime,
          size: file.size,
          url: await this.files.getDownloadUrl(fileId),
        };
      }),
    );
    return Object.assign(named, { attachments });
  }

  private async withNames(items: Expense[]): Promise<ExpenseListItemDto[]> {
    const names = await this.expenseRepo.memberNames(
      items.flatMap((e) => [e.createdBy, e.voidedBy]),
    );
    const name = (id: string | null) => (id && names.get(id)) || null;
    return items.map((e) =>
      Object.assign(e, {
        createdByName: name(e.createdBy),
        voidedByName: name(e.voidedBy),
      }),
    );
  }

  /** Stores a receipt or bill to attach to a voucher. */
  async uploadAttachment(file: IncomingFile): Promise<StoredFileDto> {
    return { fileId: (await this.files.upload(file, 'attachment')).id };
  }

  create(dto: CreateExpenseDto): Promise<Expense> {
    return this.ds.runInTransaction(async () => {
      const category = await this.categoryRepo.findByIdOrFail(dto.categoryId);
      if (!category.isActive) {
        throw new ConflictException({
          message: `"${category.name}" is no longer in use`,
          code: 'EXPENSE_CATEGORY_INACTIVE',
        });
      }
      for (const id of dto.attachmentFileIds ?? [])
        await this.files.findById(id);
      const { voucher } = await this.settings.getSection('numbering');
      const date = dto.date ?? (await this.settings.today());
      const expense = await this.expenseRepo.saveNew({
        voucherNo: await this.numbering.nextFormatted(
          'voucher',
          voucher,
          patternScope(voucher),
        ),
        categoryId: category.id,
        amount: dto.amount,
        paidFrom: dto.paidFrom,
        date,
        note: dto.note ?? null,
        attachmentFileIds: dto.attachmentFileIds ?? [],
        createdBy: this.context.current().userId,
        voidedAt: null,
        voidedBy: null,
        voidReason: null,
      });
      await this.ledger.record({
        date,
        direction: LedgerDirection.EXPENSE,
        account: dto.paidFrom,
        amount: dto.amount,
        sourceType: 'expense',
        sourceId: expense.id,
        description: `${expense.voucherNo}: ${category.name}`,
      });
      await this.audit.record({
        action: AUDIT_ACTIONS.EXPENSE_RECORDED,
        entityType: 'expense',
        entityId: expense.id,
        after: {
          voucherNo: expense.voucherNo,
          amount: dto.amount,
          paidFrom: dto.paidFrom,
        },
      });
      return expense;
    });
  }

  void(id: string, reason: string): Promise<Expense> {
    return this.ds.runInTransaction(async () => {
      const expense = await this.expenseRepo.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!expense) throw new NotFoundException(`Expense "${id}" not found`);
      if (expense.voidedAt) {
        throw new ConflictException({
          message: 'The voucher is already void',
          code: 'EXPENSE_VOID',
        });
      }
      await this.expenseRepo.updateById(id, {
        voidedAt: new Date(),
        voidedBy: this.context.current().userId,
        voidReason: reason,
      });
      await this.ledger.record({
        date: await this.settings.today(),
        direction: LedgerDirection.INCOME,
        account: expense.paidFrom,
        amount: expense.amount,
        sourceType: 'expense_void',
        sourceId: id,
        description: `${expense.voucherNo} voided`,
      });
      await this.audit.record({
        action: AUDIT_ACTIONS.EXPENSE_VOIDED,
        entityType: 'expense',
        entityId: id,
        after: { reason },
      });
      return this.expenseRepo.findByIdOrFail(id);
    });
  }
}
