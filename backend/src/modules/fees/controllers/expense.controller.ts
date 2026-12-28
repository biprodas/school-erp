import { Throttle } from '@nestjs/throttler';
import { UPLOAD_THROTTLE } from '~/common/throttling/throttle.constants';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { RequireModule } from '~/modules/plans/decorators/require-module.decorator';
import { PLAN_MODULES } from '~/modules/plans/plans.catalog';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import {
  FileUpload,
  requireFile,
  UPLOAD_BODY,
} from '~/modules/files/file-upload.interceptor';
import { CancelDto } from '../dto/invoice.dto';
import {
  BookQueryDto,
  CreateExpenseCategoryDto,
  CreateExpenseDto,
  FilterExpenseDto,
  UpdateExpenseCategoryDto,
} from '../dto/report.dto';
import {
  ExpenseDetailDto,
  ExpenseListItemDto,
  LedgerBookDto,
} from '../dto/ledger-view.dto';
import { ExpenseService } from '../services/expense.service';
import { LedgerService } from '../services/ledger.service';
import { ApiPaginatedResponse } from '~/common/decorators/api-response.decorators';
import { Expense, ExpenseCategory } from '../entities/ledger.entity';

/** Expense vouchers and their categories (PRD 6.10 ledger). */
@ApiTags('Tenant / Fees')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('expenses')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireModule(PLAN_MODULES.FEES)
export class ExpenseController {
  constructor(private readonly expenses: ExpenseService) {}

  @Get('categories')
  @RequirePermissions(PERMISSIONS.EXPENSES_MANAGE, PERMISSIONS.LEDGER_READ)
  @ResponseMessage('Expense categories')
  categories() {
    return this.expenses.categories();
  }

  @Post('categories')
  @RequirePermissions(PERMISSIONS.EXPENSES_MANAGE)
  @ResponseMessage('Expense category created')
  createCategory(@Body() dto: CreateExpenseCategoryDto) {
    return this.expenses.createCategory(dto);
  }

  @Patch('categories/:id')
  @RequirePermissions(PERMISSIONS.EXPENSES_MANAGE)
  @ResponseMessage('Expense category updated')
  updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExpenseCategoryDto,
  ): Promise<ExpenseCategory> {
    return this.expenses.updateCategory(id, dto);
  }

  @ApiPaginatedResponse(ExpenseListItemDto)
  @Get()
  @RequirePermissions(PERMISSIONS.EXPENSES_MANAGE, PERMISSIONS.LEDGER_READ)
  @ResponseMessage('Expenses')
  findAll(@Query() filter: FilterExpenseDto) {
    return this.expenses.findFiltered(filter);
  }

  /** Multipart `file` (image or PDF); pass its id in `attachmentFileIds`. */
  @Post('attachments')
  @RequirePermissions(PERMISSIONS.EXPENSES_MANAGE)
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(FileUpload('attachment'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(UPLOAD_BODY)
  @ResponseMessage('Attachment uploaded')
  upload(@UploadedFile() file?: Express.Multer.File) {
    return this.expenses.uploadAttachment(requireFile(file));
  }

  @Post()
  @RequirePermissions(PERMISSIONS.EXPENSES_MANAGE)
  @ResponseMessage('Expense recorded')
  create(@Body() dto: CreateExpenseDto): Promise<Expense> {
    return this.expenses.create(dto);
  }

  /** One voucher, with download links for its attachments. */
  @Get(':id')
  @RequirePermissions(PERMISSIONS.EXPENSES_MANAGE, PERMISSIONS.LEDGER_READ)
  @ResponseMessage('Expense')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<ExpenseDetailDto> {
    return this.expenses.findOne(id);
  }

  /** Keeps the voucher and reverses its ledger entry. */
  @Post(':id/void')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.EXPENSES_MANAGE)
  @ResponseMessage('Expense voided')
  void(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelDto,
  ): Promise<Expense> {
    return this.expenses.void(id, dto.reason);
  }
}

/** The cash book and bank book. */
@ApiTags('Tenant / Fees')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('ledger')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireModule(PLAN_MODULES.FEES)
export class LedgerController {
  constructor(private readonly ledger: LedgerService) {}

  @Get('book')
  @RequirePermissions(PERMISSIONS.LEDGER_READ)
  @ResponseMessage('Ledger book')
  book(@Query() query: BookQueryDto): Promise<LedgerBookDto> {
    return this.ledger.book(query.account, query.from, query.to);
  }
}
