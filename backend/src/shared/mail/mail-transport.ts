import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'fs';
import Handlebars from 'handlebars';
import { createTransport, type Transporter } from 'nodemailer';
import { join } from 'path';
import type { MailerConfig } from '~/config';

export interface TemplatedMail {
  to: string;
  subject: string;
  /** `templates/<template>.hbs`. */
  template: string;
  context: Record<string, unknown>;
}

/**
 * Renders `templates/<name>.hbs` with Handlebars and sends it through
 * Nodemailer (SMTP from the `mailer` config; Mailpit in development).
 *
 * Replaces `@nestjs-modules/mailer`, which this app used only for these two
 * steps: it also installs mjml, cheerio and preview-email (npm audit high
 * findings in code we never ran) and loads `@css-inline/css-inline`, a
 * native addon Windows Smart App Control refuses. Our templates already
 * carry inline styles.
 */
@Injectable()
export class MailTransport {
  private readonly transporter: Transporter;
  private readonly from: string;
  private readonly hbs = Handlebars.create();
  private readonly compiled = new Map<string, HandlebarsTemplateDelegate>();
  private readonly dir = join(__dirname, 'templates');

  constructor(config: ConfigService) {
    const cfg = config.get<MailerConfig>('mailer')!;
    this.transporter = createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      // Omit auth entirely when no user is set (Mailpit/local dev).
      ...(cfg.user ? { auth: { user: cfg.user, pass: cfg.pass } } : {}),
    });
    this.from = `"${cfg.fromName}" <${cfg.fromAddress}>`;
  }

  /** Renders the template and sends it; rejects when the transport fails. */
  async sendMail(mail: TemplatedMail): Promise<{ messageId?: string }> {
    const html = this.render(mail.template, mail.context);
    const info = (await this.transporter.sendMail({
      from: this.from,
      to: mail.to,
      subject: mail.subject,
      html,
    })) as { messageId?: string };
    return { messageId: info.messageId };
  }

  /** Strict: a missing variable is an error, not an empty string. */
  render(template: string, context: Record<string, unknown>): string {
    let compiled = this.compiled.get(template);
    if (!compiled) {
      compiled = this.hbs.compile(
        readFileSync(join(this.dir, `${template}.hbs`), 'utf-8'),
        { strict: true },
      );
      this.compiled.set(template, compiled);
    }
    return compiled(context);
  }
}
