import { Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { PlatformPermissionsGuard } from '~/common/guards/platform-permissions.guard';
import { RequirePlatformPermissions } from '~/common/decorators/require-platform-permissions.decorator';
import { PLATFORM_PERMISSIONS } from '~/common/auth/platform-permissions';
import { PlatformJwtAuthGuard } from '~/common/guards/platform-jwt-auth.guard';
import { AUDIT_ACTIONS } from '~/modules/audit/audit-actions';
import { PlatformAuditService } from '~/modules/audit/services/platform-audit.service';
import { QueueBoardTicketDto } from './dto/queue-board-ticket.dto';
import { QueueBoardService } from './queue-board.service';

@ApiTags('Platform / Queues')
@ApiBearerAuth('platform-jwt')
@Controller('platform/queues')
@UseGuards(PlatformJwtAuthGuard, PlatformPermissionsGuard)
@RequirePlatformPermissions(PLATFORM_PERMISSIONS.QUEUES_MANAGE)
export class QueueBoardController {
  constructor(
    private readonly board: QueueBoardService,
    private readonly platformAudit: PlatformAuditService,
  ) {}

  /**
   * A one-time link (valid 60 s, `queues:manage`) that opens the Bull Board dashboard in the
   * browser. Prefix the returned path with the API origin.
   */
  @Post('ticket')
  @HttpCode(200)
  @ResponseMessage('Queue dashboard link')
  async ticket(@Req() req: Request): Promise<QueueBoardTicketDto> {
    const user = req.user!;
    const result = await this.board.issueTicket(user.userId, user.sessionId);
    await this.platformAudit.record({
      action: AUDIT_ACTIONS.QUEUE_BOARD_OPENED,
      entityType: 'queue_board',
    });
    return result;
  }
}
