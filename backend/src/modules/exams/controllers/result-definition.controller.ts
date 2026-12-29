import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import type { PermissionKey } from '~/modules/rbac/permissions.catalog';
import { AccessScope } from '~/modules/access-scope/access-scope.service';
import { RequireModule } from '~/modules/plans/decorators/require-module.decorator';
import { PLAN_MODULES } from '~/modules/plans/plans.catalog';
import {
  CreateResultDefinitionDto,
  FilterResultDefinitionDto,
  MeritQueryDto,
  ReportCardsDto,
  ResultExportDto,
  ResultsQueryDto,
} from '../dto/result.dto';
import {
  FailedResultDto,
  ReportCardsStatusDto,
  ResultDefinitionDetailDto,
  ResultDefinitionViewDto,
  ResultRowDto,
  ResultViewDto,
  SubjectAnalysisDto,
} from '../dto/result-view.dto';
import {
  definitionActions,
  ResultDefinitionService,
} from '../services/result-definition.service';
import { ResultDocumentService } from '../services/result-document.service';
import { ResultService, withCanRemark } from '../services/result.service';
import { ApiEmptyResponse } from '~/common/decorators/api-response.decorators';

/** Tabulation, publishing and result sheets per definition (PRD 6.9). */
@ApiTags('Tenant / Results')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('result-definitions')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ResultDefinitionController {
  constructor(
    private readonly definitions: ResultDefinitionService,
    private readonly results: ResultService,
    private readonly documents: ResultDocumentService,
    private readonly scope: AccessScope,
  ) {}

  /** With each one's status (sheets approved, current, published). */
  @Get()
  @RequirePermissions(PERMISSIONS.RESULTS_READ)
  @ResponseMessage('Result definitions')
  async findAll(
    @Query() filter: FilterResultDefinitionDto,
  ): Promise<ResultDefinitionViewDto[]> {
    return this.view(await this.definitions.findFiltered(filter));
  }

  /** A combined result, e.g. 30% half-yearly + 70% annual. */
  @Post()
  @RequirePermissions(PERMISSIONS.RESULTS_PUBLISH)
  @ResponseMessage('Result definition created')
  async create(
    @Body() dto: CreateResultDefinitionDto,
  ): Promise<ResultDefinitionViewDto> {
    await this.assertSchoolWide(PERMISSIONS.RESULTS_PUBLISH);
    return this.viewOne(await this.definitions.create(dto));
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.RESULTS_READ)
  @ResponseMessage('Result definition')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ResultDefinitionViewDto> {
    return this.viewOne(await this.definitions.findById(id));
  }

  @ApiEmptyResponse()
  @Delete(':id')
  @RequirePermissions(PERMISSIONS.RESULTS_PUBLISH)
  @ResponseMessage('Result definition deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.assertSchoolWide(PERMISSIONS.RESULTS_PUBLISH);
    await this.definitions.remove(id);
  }

  /** Runs tabulation now (it also runs by itself on the last approval). */
  @Post(':id/tabulate')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PERMISSIONS.RESULTS_APPROVE)
  @ResponseMessage('Tabulation started')
  async tabulate(@Param('id', ParseUUIDPipe) id: string) {
    await this.assertSchoolWide(PERMISSIONS.RESULTS_APPROVE);
    return this.definitions.startTabulation(id);
  }

  /** Only while results are current (`RESULTS_NOT_CURRENT`). */
  @Post(':id/publish')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.RESULTS_PUBLISH)
  @ResponseMessage('Results published')
  async publish(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ResultDefinitionViewDto> {
    await this.assertSchoolWide(PERMISSIONS.RESULTS_PUBLISH);
    return this.viewOne(await this.definitions.publish(id));
  }

  /** The tabulation sheet (class merit order). */
  @Get(':id/results')
  @RequirePermissions(PERMISSIONS.RESULTS_READ)
  @ResponseMessage('Results')
  async rows(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ResultsQueryDto,
  ): Promise<ResultViewDto[]> {
    const home = await this.scope.homeSections(PERMISSIONS.RESULTS_REMARKS);
    return (await this.results.rows(id, q.sectionId, await this.allowed())).map(
      (r) => withCanRemark(r, home),
    );
  }

  @Get(':id/merit-list')
  @RequirePermissions(PERMISSIONS.RESULTS_READ)
  @ResponseMessage('Merit list')
  async merit(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: MeritQueryDto,
  ): Promise<ResultRowDto[]> {
    return this.results.merit(id, q.sectionId, await this.allowed(), q.limit);
  }

  @Get(':id/failed')
  @RequirePermissions(PERMISSIONS.RESULTS_READ)
  @ResponseMessage('Failed list')
  async failed(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ResultsQueryDto,
  ): Promise<FailedResultDto[]> {
    return this.results.failed(id, q.sectionId, await this.allowed());
  }

  @Get(':id/analysis')
  @RequirePermissions(PERMISSIONS.RESULTS_READ)
  @ResponseMessage('Subject-wise analysis')
  async analysis(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ResultsQueryDto,
  ): Promise<SubjectAnalysisDto[]> {
    return this.results.analysis(id, q.sectionId, await this.allowed());
  }

  /** A sheet as Excel or PDF (job); limited to the caller's sections. */
  @Post(':id/exports')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PERMISSIONS.RESULTS_READ)
  @ResponseMessage('Export started')
  async export(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResultExportDto,
  ) {
    return this.documents.startExport(id, dto, await this.allowed());
  }

  /** How far each section's report cards are (the caller's sections). */
  @Get(':id/report-cards')
  @RequirePermissions(PERMISSIONS.REPORT_CARDS_PRINT)
  @RequireModule(PLAN_MODULES.REPORT_CARDS)
  @ResponseMessage('Report cards')
  async reportCardStatus(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReportCardsStatusDto> {
    return this.documents.reportCards(
      id,
      await this.scope.sections(PERMISSIONS.REPORT_CARDS_PRINT),
    );
  }

  /** Report cards for a section: one PDF each plus the whole section. */
  @Post(':id/report-cards')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PERMISSIONS.REPORT_CARDS_PRINT)
  @RequireModule(PLAN_MODULES.REPORT_CARDS)
  @ResponseMessage('Report cards started')
  async reportCards(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReportCardsDto,
  ) {
    if (
      !(await this.scope.canAccessSection(
        PERMISSIONS.REPORT_CARDS_PRINT,
        dto.sectionId,
      ))
    ) {
      throw new NotFoundException('Section not found');
    }
    return this.documents.startReportCards(id, dto);
  }

  private allowed() {
    return this.scope.sections(PERMISSIONS.RESULTS_READ);
  }

  /** Adds what the caller may do with each. */
  private async view(
    definitions: ResultDefinitionDetailDto[],
  ): Promise<ResultDefinitionViewDto[]> {
    const wide = async (key: PermissionKey) =>
      (await this.scope.sections(key)) === null;
    const may = {
      approve: await wide(PERMISSIONS.RESULTS_APPROVE),
      publish: await wide(PERMISSIONS.RESULTS_PUBLISH),
    };
    return definitions.map((d) =>
      Object.assign(d, { actions: definitionActions(d, may) }),
    );
  }

  private async viewOne(definition: ResultDefinitionDetailDto) {
    return (await this.view([definition]))[0];
  }

  /** Class-wide actions need the key school-wide, not per section. */
  private async assertSchoolWide(key: PermissionKey) {
    if ((await this.scope.sections(key)) !== null) {
      throw new ForbiddenException({
        message: 'This needs the permission school-wide',
        code: 'SCHOOL_WIDE_ONLY',
      });
    }
  }
}
