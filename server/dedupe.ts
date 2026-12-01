// One try per person: two entries are the same person if the phone OR the email matches, however it was typed.

/** same number however it's typed: +91 98765 43210, 09876543210 and 9876543210 all match on the last 10 digits */
export const samePhone = (p: string) => p.replace(/\D/g, '').slice(-10);
/** same inbox: case, +tags everywhere, and dots for Gmail are ignored */
export function sameEmail(e: string) {
  const [user = '', domain = ''] = e.trim().toLowerCase().split('@');
  const d = domain === 'googlemail.com' ? 'gmail.com' : domain;
  let u = user.split('+')[0];
  if (d === 'gmail.com') u = u.replace(/\./g, '');
  return `${u}@${d}`;
}
