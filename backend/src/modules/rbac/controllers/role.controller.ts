import { RequireModule } from '~/modules/plans/decorators/require-module.decorator';
import { PLAN_MODULES } from '~/modules/plans/plans.catalog';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import { RequirePermissions } from '../decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions.catalog';
import { RoleService } from '../services/role.service';
import { CreateRoleDto } from '../dto/create-role.dto';
import { UpdateRoleDto } from '../dto/update-role.dto';
import { SetPermissionsDto } from '../dto/set-permissions.dto';
import { RoleListItemDto } from '../dto/role-list-item.dto';
import { CloneRoleDto } from '../dto/clone-role.dto';
import { ApiEmptyResponse } from '~/common/decorators/api-response.decorators';

@ApiTags('Tenant / Roles')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('roles')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ROLES_READ)
  findAll(): Promise<RoleListItemDto[]> {
    return this.roleService.findAllForCaller();
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ROLES_READ)
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<RoleListItemDto> {
    return this.roleService.findOneForCaller(id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ROLES_MANAGE)
  @RequireModule(PLAN_MODULES.CUSTOM_ROLES)
  create(@Body() dto: CreateRoleDto) {
    return this.roleService.create(dto);
  }

  @Post(':id/clone')
  @RequirePermissions(PERMISSIONS.ROLES_MANAGE)
  @RequireModule(PLAN_MODULES.CUSTOM_ROLES)
  clone(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CloneRoleDto) {
    return this.roleService.clone(id, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.ROLES_MANAGE)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoleDto) {
    return this.roleService.update(id, dto);
  }

  @Put(':id/permissions')
  @RequirePermissions(PERMISSIONS.ROLES_MANAGE)
  setPermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetPermissionsDto,
  ) {
    return this.roleService.setPermissions(id, dto.permissions);
  }

  @ApiEmptyResponse()
  @Delete(':id')
  @RequirePermissions(PERMISSIONS.ROLES_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('force') force?: string,
  ) {
    await this.roleService.remove(id, force === 'true');
  }
}
