// Contact helpers: matching for one-try-per-person, plus cleaning of anything a player types.

export const samePhone = (p: string) => p.replace(/\D/g, '').slice(-10);
export function sameEmail(e: string) {
  const [user = '', domain = ''] = e.trim().toLowerCase().split('@');
  const d = domain === 'googlemail.com' ? 'gmail.com' : domain;
  let u = user.split('+')[0];
  if (d === 'gmail.com') u = u.replace(/\./g, '');
  return `${u}@${d}`;
}

/** Strips control and invisible formatting characters (zero-width, right-to-left overrides) and squeezes spaces. */
export const cleanName = (s: unknown) =>
  typeof s === 'string' ? s.replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/ +/g, ' ').trim() : '';

/** CSV cell that Excel/Sheets will never run as a formula (a name like "=HYPERLINK(...)" stays plain text). */
export function csvCell(v: unknown) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^\+\d+$/.test(s)) s = `'${s}`; // phone numbers like +919876543210 stay as they are
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
