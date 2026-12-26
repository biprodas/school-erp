import type { MailerOptions, TemplateAdapter } from '@nestjs-modules/mailer';
import { readFileSync } from 'fs';
import Handlebars from 'handlebars';
import { join } from 'path';

/**
 * Renders `<template dir>/<name>.hbs` with Handlebars. Replaces the mailer's own
 * `HandlebarsAdapter`, which loads `@css-inline/css-inline` (a native addon)
 * at import time: our templates already carry inline styles, and the unsigned
 * binary is refused by Windows Smart App Control, which crashed the app on boot.
 */
export class HandlebarsTemplateAdapter implements TemplateAdapter {
  private readonly hbs = Handlebars.create();
  private readonly compiled = new Map<string, HandlebarsTemplateDelegate>();

  compile(
    mail: { data: { template: string; context?: unknown; html?: string } },
    callback: (err?: unknown) => void,
    options: MailerOptions,
  ): void {
    try {
      const name = mail.data.template;
      let render = this.compiled.get(name);
      if (!render) {
        const path = join(options.template?.dir ?? '', `${name}.hbs`);
        render = this.hbs.compile(
          readFileSync(path, 'utf-8'),
          options.template?.options as CompileOptions | undefined,
        );
        this.compiled.set(name, render);
      }
      mail.data.html = render(mail.data.context ?? {});
      callback();
    } catch (err) {
      callback(err);
    }
  }
}
