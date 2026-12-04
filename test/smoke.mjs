// End-to-end API checks against a running Glyde server (takes ~35 s: it plays one real 30 s run).
// Usage: npm run smoke -- http://localhost:5173
// It saves one entry named "Test 1" with a t…@example.com email; remove it afterwards on a live board (see HANDOFF.md).
const B = process.argv[2] ?? 'http://localhost:5173';
const tag = Date.now() % 1e7;
const who = (n) => ({ name: `Test ${n}`, phone: `+91 9${String(tag).padStart(7, '0')}${n}`.slice(0, 18), email: `t${tag}${n}@example.com`, consent: true });
const post = async (p, body, raw) => {
  const r = await fetch(B + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: raw ?? JSON.stringify(body) });
  return { s: r.status, h: r.headers, j: await r.json().catch(() => null) };
};
let fails = 0;
const ok = (cond, msg, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}${cond ? '' : '  ' + JSON.stringify(extra)}`); if (!cond) fails++; };
const typeWords = (text, n, t0 = 1000, step = 180) => {
  const ev = []; let t = t0;
  for (const ch of text.split(' ').slice(0, n).join(' ') + ' ') ev.push([(t += step), ch]);
  return ev;
};

// validation
ok((await post('/api/start', { ...who(1), name: { x: 1 } })).j?.field === 'name', 'object as name is rejected');
ok((await post('/api/start', { ...who(1), name: '​​ ' })).j?.field === 'name', 'invisible-only name is rejected');
ok((await post('/api/start', { ...who(1), phone: '12' })).j?.field === 'phone', 'short phone is rejected');
ok((await post('/api/start', { ...who(1), email: 'nope' })).j?.field === 'email', 'bad email is rejected');
ok((await post('/api/start', { ...who(1), consent: 'yes' })).j?.field === 'consent', 'consent must be true');
const bad = await post('/api/start', null, '{broken json');
ok(bad.s === 400 && bad.j?.error === 'Bad request.', 'broken JSON gets a short 400, no stack trace', bad);
ok(bad.h.get('x-content-type-options') === 'nosniff' && bad.h.get('x-frame-options') === 'DENY' && !bad.h.get('x-powered-by'), 'security headers set, x-powered-by hidden');

// start: one try, enforced at start
const a = await post('/api/start', who(1));
ok(a.s === 200 && a.j.ticket && a.j.passage?.text, 'player A starts and gets a paragraph');
const a2 = await post('/api/start', { ...who(1), phone: who(1).phone.replace('+91 ', '0') });
ok(a2.s === 409 && /already started/.test(a2.j.error), 'A cannot start again (same phone, other format)', a2.j);
const a3 = await post('/api/start', { ...who(9), email: who(1).email.toUpperCase() });
ok(a3.s === 409, 'A cannot start again (same email, other case)', a3.j);

// fake / tampered submissions
const text = a.j.passage.text;
const tampered = a.j.ticket.slice(0, -2) + (a.j.ticket.endsWith('A') ? 'BB' : 'AA');
ok((await post('/api/entries', { ticket: tampered, events: typeWords(text, 3) })).s === 422, 'tampered ticket is rejected');
const instant = await post('/api/entries', { ticket: a.j.ticket, events: typeWords(text, 3) });
ok(instant.s === 422 && /timing/.test(instant.j.error), 'a 30 s run submitted instantly is rejected (timing)', instant.j);
const bot = await post('/api/entries', { ticket: a.j.ticket, events: typeWords(text, 60, 1000, 5) });
ok(bot.s === 422 && /implausible|timing/.test(bot.j.error), 'superhuman speed is rejected', bot.j);
ok((await post('/api/entries', { ticket: a.j.ticket, events: 'x' })).s === 422, 'garbage events are rejected');

// a real run: type a few words, let the 30 s clock run out, then save
console.log('…waiting 31 s for a real timed run');
await new Promise((r) => setTimeout(r, 31_000));
const save = await post('/api/entries', { ticket: a.j.ticket, events: typeWords(text, 6) });
ok(save.s === 201 && Number.isInteger(save.j.id) && save.j.score > 0 && save.j.parts.bonus === 0, 'timed-out run saves with an id, score, no finish bonus', save.j);
const again = await post('/api/entries', { ticket: a.j.ticket, events: typeWords(text, 6) });
ok(again.s === 409, 'the same ticket cannot be cashed twice', again.j);
const a4 = await post('/api/start', who(1));
ok(a4.s === 409 && a4.j.rank >= 1 && a4.j.score === save.j.score, 'after saving, A sees "already played" with their score and rank', a4.j);

// board shows names only
const board = await (await fetch(B + '/api/leaderboard')).json();
const flat = JSON.stringify(board);
ok(board.rows.some((r) => r.id === save.j.id), 'saved entry is on the board by id');
ok(!flat.includes(who(1).email) && !flat.includes('example.com') && !/"\+?\d{10,15}"/.test(flat), 'board leaks no phone or email');
ok((await fetch(B + '/api/nope')).status === 404, 'unknown API path is a JSON 404');

console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
