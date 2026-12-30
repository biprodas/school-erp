import type { Letterhead } from '~/shared/pdf/letterhead';
import type { ProfileSettings } from './settings.types';

const join = (parts: (string | null)[], separator: string) =>
  parts.filter(Boolean).join(separator) || null;

/** The school's letterhead: its profile, less what the school turned off. */
export function letterheadOf(
  org: { name: string; eiin: string | null },
  profile: ProfileSettings,
  logo: string | null,
): Letterhead {
  const { address: a, letterhead: show } = profile;
  return {
    name: org.name,
    nameBn: profile.nameBn,
    logo: show.showLogo ? logo : null,
    tagline: show.tagline,
    // "Mirpur, Dhaka 1216": the post code follows the district, as posted.
    address: show.showAddress
      ? join(
          [a.line1, a.line2, a.area, join([a.district, a.postCode], ' ')],
          ', ',
        )
      : null,
    contact: show.showContact
      ? join([profile.phone, profile.email, profile.website], ' · ')
      : null,
    eiin: show.showEiin ? org.eiin : null,
    footer: show.footerText,
  };
}
