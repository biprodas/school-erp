import { Global, Module } from '@nestjs/common';
import { MailController } from './mail.controller';
import { MailService } from './mail.service';
import { MailTransport } from './mail-transport';

/**
 * Email infrastructure: {@link MailTransport} (Nodemailer + Handlebars
 * templates) and the domain-level {@link MailService}. Global so any platform
 * or tenanted module can inject `MailService` without re-importing.
 */
@Global()
@Module({
  // The dev/mail endpoints are unauthenticated, so they only exist outside production.
  controllers: process.env.NODE_ENV === 'production' ? [] : [MailController],
  providers: [MailTransport, MailService],
  exports: [MailService],
})
export class MailModule {}
