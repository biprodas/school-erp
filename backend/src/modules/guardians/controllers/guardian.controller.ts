import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import { AccessScope } from '~/modules/access-scope/access-scope.service';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { CreateGuardianDto } from '../dto/create-guardian.dto';
import { FilterGuardianDto } from '../dto/filter-guardian.dto';
import { UpdateGuardianDto } from '../dto/update-guardian.dto';
import { GuardianService } from '../services/guardian.service';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import {
  ApiEmptyResponse,
  ApiPaginatedResponse,
} from '~/common/decorators/api-response.decorators';
import { Guardian } from '../entities/guardian.entity';
import { GuardianChildDto } from '../dto/guardian-child.dto';

@ApiTags('Tenant / Guardians')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('guardians')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class GuardianController {
  constructor(
    private readonly guardianService: GuardianService,
    private readonly scope: AccessScope,
  ) {}

  /** A teacher with assigned scope sees the guardians of their students. */
  @ApiPaginatedResponse(Guardian)
  @Get()
  @RequirePermissions(PERMISSIONS.GUARDIANS_READ)
  @ResponseMessage('List of guardians')
  async findAll(@Query() filter: FilterGuardianDto) {
    const allowed = await this.scope.sections(PERMISSIONS.GUARDIANS_READ);
    return this.guardianService.findFiltered(filter, allowed);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.GUARDIANS_CREATE)
  @ResponseMessage('Guardian created')
  async create(@Body() dto: CreateGuardianDto) {
    this.guardianService.assertMayWriteNid(dto, await this.sensitive());
    return this.guardianService.create(dto);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.GUARDIANS_READ)
  @ResponseMessage('Guardian found')
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const allowed = await this.scope.sections(PERMISSIONS.GUARDIANS_READ);
    await this.guardianService.assertReachable(id, allowed);
    return this.guardianService.findOneView(id, await this.sensitive());
  }

  /** The guardian's children the caller reaches, with their class. */
  @Get(':id/students')
  @RequirePermissions(PERMISSIONS.GUARDIANS_READ)
  @ResponseMessage("Guardian's students")
  async students(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GuardianChildDto[]> {
    const allowed = await this.scope.sections(PERMISSIONS.GUARDIANS_READ);
    await this.guardianService.assertReachable(id, allowed);
    return this.guardianService.children(id, allowed);
  }

  /** A one-time password for the guardian's portal login (printed slip). */
  @Post(':id/portal-slip')
  @RequirePermissions(PERMISSIONS.GUARDIANS_UPDATE)
  @ResponseMessage('Portal password issued')
  portalSlip(@Param('id', ParseUUIDPipe) id: string) {
    return this.guardianService.portalSlip(id);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.GUARDIANS_UPDATE)
  @ResponseMessage('Guardian updated')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGuardianDto,
  ) {
    this.guardianService.assertMayWriteNid(dto, await this.sensitive());
    return this.guardianService.update(id, dto);
  }

  @ApiEmptyResponse()
  @Delete(':id')
  @RequirePermissions(PERMISSIONS.GUARDIANS_DELETE)
  @ResponseMessage('Guardian deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.guardianService.remove(id);
  }

  /** Whether the caller reaches guardians' NIDs. */
  private sensitive(): Promise<boolean> {
    return this.scope.can(PERMISSIONS.GUARDIANS_READ_SENSITIVE);
  }
}
