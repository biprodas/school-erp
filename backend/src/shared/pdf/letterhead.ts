/**
 * What heads (and ends) every document the school prints: the
 * `letterhead` partial's data. A part that is off or empty is null.
 */
export interface Letterhead {
  name: string;
  nameBn: string | null;
  /** A data URI. */
  logo: string | null;
  tagline: string | null;
  address: string | null;
  contact: string | null;
  eiin: string | null;
  footer: string | null;
}

/** Base styles; a page scales the heading by setting `.lh{font-size}`. */
export const LETTERHEAD_CSS = `
.lh{text-align:center;font-size:10pt;line-height:1.35}
.lh-logo{height:4.6em;max-width:16em;object-fit:contain}
.lh-name{font-size:1.6em;font-weight:bold;line-height:1.2}
.lh-bn{font-size:1.25em}
.lh-line{font-size:.85em;color:#333}
.lh-foot{margin-top:4mm;padding-top:1mm;border-top:1px solid #bbb;text-align:center;font-size:7.5pt;color:#444}
`;
