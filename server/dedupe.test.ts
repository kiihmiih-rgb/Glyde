import { test } from 'node:test';
import assert from 'node:assert/strict';
import { samePhone, sameEmail } from './dedupe.ts';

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
