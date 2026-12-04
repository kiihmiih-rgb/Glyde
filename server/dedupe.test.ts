import { test } from 'node:test';
import assert from 'node:assert/strict';
import { samePhone, sameEmail, cleanName, csvCell } from './dedupe.ts';

test('same phone however it is formatted', () => {
  const a = samePhone('+91 98765 43210');
  for (const v of ['9876543210', '09876543210', '+919876543210', '98765-43210', '(+91) 98765 43210']) assert.equal(samePhone(v), a, v);
  assert.notEqual(samePhone('9876543211'), a);
});

test('same inbox however it is typed', () => {
  const a = sameEmail('priyas@gmail.com');
  for (const v of ['Priya.S@gmail.com', 'priyas+booth@gmail.com', 'P.r.i.y.a.s@googlemail.com', ' PRIYAS@GMAIL.COM ']) assert.equal(sameEmail(v), a, v);
  assert.equal(sameEmail('a.b+x@kreo.in'), 'a.b@kreo.in');           // dots matter outside Gmail
  assert.notEqual(sameEmail('a.b@kreo.in'), sameEmail('ab@kreo.in'));
});

test('names lose invisible and control characters', () => {
  assert.equal(cleanName('  Priya ​ Sharma‮ '), 'Priya Sharma');
  assert.equal(cleanName('A\u0000B\tC'), 'AB C');                   // tabs become spaces, other control chars vanish
  assert.equal(cleanName({ name: 'x' }), '');                       // non-strings are rejected, not "[object Object]"
  assert.equal(cleanName('Zoë Ålund 李雷'), 'Zoë Ålund 李雷');
});

test('CSV cells never run as spreadsheet formulas', () => {
  assert.equal(csvCell('=HYPERLINK("http://x","win")'), `"'=HYPERLINK(""http://x"",""win"")"`);
  for (const v of ['+cmd', '-2+3', '@SUM(A1)']) assert.ok(csvCell(v).startsWith("'"), v);
  assert.equal(csvCell('+919876543210'), '+919876543210'); // a phone number stays a phone number
  assert.equal(csvCell('Priya, S'), '"Priya, S"');
});
