import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SessionModule } from '~/modules/auth/session.module';
import { QueueBoardController } from './queue-board.controller';
import { QueueBoardService } from './queue-board.service';

/**
 * Bull Board for platform staff with `queues:manage`: `POST /platform/queues/ticket` issues
 * a one-time link, and `configureApp` mounts the dashboard itself (an Express
 * router) at `/api/platform/queues/board`.
 */
@Module({
  imports: [ConfigModule, SessionModule],
  controllers: [QueueBoardController],
  providers: [QueueBoardService],
  exports: [QueueBoardService],
})
export class QueueBoardModule {}
