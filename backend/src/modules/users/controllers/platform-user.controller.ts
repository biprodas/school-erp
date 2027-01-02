import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ReqContext } from '~/common/decorators/request-context.decorator';
import { RequestContextDto } from '~/common/dto/request-context.dto';
import { PlatformJwtAuthGuard } from '~/common/guards/platform-jwt-auth.guard';
import { PlatformPermissionsGuard } from '~/common/guards/platform-permissions.guard';
import { RequirePlatformPermissions } from '~/common/decorators/require-platform-permissions.decorator';
import {
  PLATFORM_PERMISSIONS,
  platformCan,
} from '~/common/auth/platform-permissions';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CreatedUserDto, CreateUserDto } from '../dto/create-user.dto';
import { FilterUserDto } from '../dto/filter-user.dto';
import { UpdateUserDto } from '../dto/update-user.dto';
import { UserService } from '../services/user.service';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import {
  ApiEmptyResponse,
  ApiPaginatedResponse,
} from '~/common/decorators/api-response.decorators';
import { User } from '../entities/user.entity';

@ApiTags('Platform / Users')
@ApiBearerAuth('platform-jwt')
@Controller('platform/users')
@UseGuards(PlatformJwtAuthGuard, PlatformPermissionsGuard)
export class PlatformUserController {
  constructor(private readonly userService: UserService) {}

  /** Accounts across schools; `?kind=staff` for the platform's own people. */
  @ApiPaginatedResponse(User)
  @Get()
  @RequirePlatformPermissions(PLATFORM_PERMISSIONS.PLATFORM_USERS_READ)
  @ResponseMessage('List of users')
  findAll(
    @ReqContext() ctx: RequestContextDto,
    @Query() filterUserDto: FilterUserDto,
  ) {
    return this.userService.findAll(ctx, filterUserDto);
  }

  @Post()
  @RequirePlatformPermissions(PLATFORM_PERMISSIONS.PLATFORM_USERS_MANAGE)
  @ResponseMessage('User created')
  create(
    @ReqContext() ctx: RequestContextDto,
    @Body() createUserDto: CreateUserDto,
  ): Promise<CreatedUserDto> {
    return this.userService.createPlatformUser(ctx, createUserDto);
  }

  @Get(':id')
  @ResponseMessage('User found')
  findOne(
    @ReqContext() ctx: RequestContextDto,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const canRead = platformCan(
      ctx.user?.platformRole,
      PLATFORM_PERMISSIONS.PLATFORM_USERS_READ,
    );
    if (!canRead && ctx.user?.id !== id) {
      throw new ForbiddenException('Access denied');
    }
    return this.userService.findById(ctx, id);
  }

  @Patch(':id')
  @ResponseMessage('User updated')
  update(
    @ReqContext() ctx: RequestContextDto,
    @Param('id', ParseUUIDPipe) targetId: string,
    @Body() updateUserDto: UpdateUserDto,
  ) {
    return this.userService.update(ctx, targetId, updateUserDto);
  }

  @ApiEmptyResponse()
  @Delete(':id')
  @RequirePlatformPermissions(PLATFORM_PERMISSIONS.PLATFORM_USERS_MANAGE)
  @ResponseMessage('User deleted')
  async remove(
    @ReqContext() ctx: RequestContextDto,
    @Param('id', ParseUUIDPipe) targetId: string,
  ) {
    await this.userService.remove(ctx, targetId);
  }
}
