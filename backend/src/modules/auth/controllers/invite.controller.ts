import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import { InviteUserDto } from '../dto/invite-user.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { InviteService } from '../services/invite.service';
import { InviteResultDto } from '../dto/invite-result.dto';

/**
 * `POST /users/invite`. Lives in AuthModule (it mints activation tokens);
 * the rest of `/users` is in UserModule.
 */
@ApiTags('Tenant / Users')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class InviteController {
  constructor(private readonly inviteService: InviteService) {}

  /**
   * Adds someone to this school. Email → activation link; phone only → a
   * temporary password returned once, for a printed slip; existing account →
   * linked as-is.
   */
  @Post('invite')
  @ApiCreatedResponse({ type: InviteResultDto })
  @RequirePermissions(PERMISSIONS.USERS_CREATE)
  @ResponseMessage('User invited')
  invite(@Body() dto: InviteUserDto) {
    return this.inviteService.invite(dto);
  }

  /**
   * Sends the invite again to a member who hasn't set a password: a new
   * activation link, or a new slip password for phone-only accounts.
   */
  @Post(':id/reinvite')
  @HttpCode(200)
  @ApiOkResponse({ type: InviteResultDto })
  @RequirePermissions(PERMISSIONS.USERS_CREATE)
  @ResponseMessage('Invite sent again')
  reinvite(@Param('id', ParseUUIDPipe) id: string) {
    return this.inviteService.reinvite(id);
  }
}
