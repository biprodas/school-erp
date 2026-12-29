import { NOTIFICATION_EVENTS } from '~/modules/settings/settings.types';
import { LOCALES } from '~/shared/locale/locales';
import {
  DEFAULT_TEMPLATES,
  render,
  TEMPLATE_VARIABLES,
  unknownVariables,
} from './notification-templates';

describe('notification templates', () => {
  it('has a default in every language, using only variables it is given', () => {
    for (const key of NOTIFICATION_EVENTS) {
      for (const locale of LOCALES) {
        const { subject, body } = DEFAULT_TEMPLATES[key][locale];
        expect(subject).toBeTruthy();
        expect(unknownVariables(key, `${subject} ${body}`)).toEqual([]);
      }
    }
  });

  it('fills in every listed variable', () => {
    for (const names of Object.values(TEMPLATE_VARIABLES)) {
      const text = names.map((n) => `{${n}}`).join(' ');
      const vars = Object.fromEntries(names.map((n) => [n, n.toUpperCase()]));
      expect(render(text, vars)).toBe(
        names.map((n) => n.toUpperCase()).join(' '),
      );
    }
  });

  it('finds placeholders that would go out unfilled', () => {
    expect(
      unknownVariables('noticePublished', '{title} {Title} {student name} {}'),
    ).toEqual(['Title', 'student name', '']);
    expect(unknownVariables('feeDue', 'Pay {amount} by {due_date}')).toEqual(
      [],
    );
  });
});
