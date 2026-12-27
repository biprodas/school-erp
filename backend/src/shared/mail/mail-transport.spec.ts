import { ConfigService } from '@nestjs/config';
import { MailTransport } from './mail-transport';

const config = {
  get: () => ({
    host: 'localhost',
    port: 1025,
    secure: false,
    user: '',
    pass: '',
    fromName: 'School ERP',
    fromAddress: 'no-reply@e2e.test',
  }),
} as unknown as ConfigService;

describe('MailTransport', () => {
  const transport = new MailTransport(config);
  const notification = {
    lang: 'en',
    subject: 'Fees due',
    paragraphs: ['Tuition for March is due.'],
    link: 'https://acme.lvh.me/app/fees',
    openLabel: 'Open',
    schoolName: 'Acme School',
  };

  it('renders a template with its context', () => {
    const html = transport.render('notification', notification);

    expect(html).toContain('Tuition for March is due.');
    expect(html).toContain('https://acme.lvh.me/app/fees');
  });

  it('refuses a context missing a variable the template uses', () => {
    const { subject: _missing, ...partial } = notification;

    expect(() => transport.render('notification', partial)).toThrow();
  });
});
