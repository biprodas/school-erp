import { letterheadOf } from './letterhead';
import { DEFAULT_SETTINGS, mergeSettings } from './settings.defaults';

const profile = (patch: object) =>
  mergeSettings(DEFAULT_SETTINGS.profile, patch);
const org = { name: 'Acme School', eiin: '108000' };

describe('letterheadOf', () => {
  it('joins the address and the contact details that are filled in', () => {
    const letterhead = letterheadOf(
      org,
      profile({
        address: {
          line1: '12 Mirpur Road',
          district: 'Dhaka',
          postCode: '1216',
        },
        phone: '01711000000',
        website: 'https://acme.edu.bd',
        letterhead: { tagline: 'Learn and lead', footerText: 'Keep this safe' },
      }),
      'data:image/png;base64,AA',
    );
    expect(letterhead).toEqual({
      name: 'Acme School',
      nameBn: null,
      logo: 'data:image/png;base64,AA',
      tagline: 'Learn and lead',
      address: '12 Mirpur Road, Dhaka 1216',
      contact: '01711000000 · https://acme.edu.bd',
      eiin: '108000',
      footer: 'Keep this safe',
    });
  });

  it('leaves out what the school turned off', () => {
    const letterhead = letterheadOf(
      org,
      profile({
        address: { line1: '12 Mirpur Road' },
        phone: '01711000000',
        letterhead: {
          showLogo: false,
          showAddress: false,
          showContact: false,
          showEiin: false,
        },
      }),
      'data:image/png;base64,AA',
    );
    expect(letterhead).toMatchObject({
      logo: null,
      address: null,
      contact: null,
      eiin: null,
    });
  });

  it('prints only the name for a school that filled in nothing', () => {
    expect(
      letterheadOf({ name: 'New', eiin: null }, profile({}), null),
    ).toEqual({
      name: 'New',
      nameBn: null,
      logo: null,
      tagline: null,
      address: null,
      contact: null,
      eiin: null,
      footer: null,
    });
  });
});
