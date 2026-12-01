// Flight engine: pure typing state machine shared by the browser (live play)
// and the server (replays the raw keystroke log to compute the official score).

export type Difficulty = 'CADET' | 'COMMANDER' | 'VANGUARD';
export type FlightEvent = [t: number, key: string]; // t = ms since page clock; key = char | 'Backspace'
export type Sample = { t: number; progress: number; wpm: number; hull: number; mult: number };

export const HULL_DAMAGE_PER_ERROR = 2;
export const MAX_WARP = 5;
export const WORDS_PER_WARP_STAGE = 5;
export const COMPLETION_BONUS: Record<Difficulty, number> = { CADET: 500, COMMANDER: 1000, VANGUARD: 2000 };
const MAX_OVERTYPE = 12;
/** each run lasts at most this long, from the first key */
export const TIME_LIMIT_MS = 30_000;

export const warpFor = (streak: number) => Math.min(MAX_WARP, 1 + Math.floor(streak / WORDS_PER_WARP_STAGE));

export type ScoreParts = { base: number; hullFactor: number; warp: number; bonus: number; score: number };

/** Mission Score = floor((WPM*10) * (hull/100)^2 * warp + completionBonus) */
export function missionScore(wpm: number, hull: number, warp: number, bonus: number): ScoreParts {
  const base = wpm * 10;
  const hullFactor = (Math.max(0, hull) / 100) ** 2;
  return { base, hullFactor, warp, bonus, score: Math.floor(base * hullFactor * warp + bonus) };
}

export class Flight {
  readonly words: string[];
  readonly totalChars: number;
  typed: string[] = [''];
  idx = 0;
  dirty = false; // a wrong key was pressed in the current word (even if later fixed)
  startT: number | null = null;
  lastT = 0;
  hull = 100;
  streak = 0;
  maxStreak = 0;
  correctChars = 0;
  keystrokes = 0;
  wrongKeystrokes = 0;
  uncorrected = 0;
  warpSum = 0;
  warpWeight = 0;
  done = false;
  breached = false;
  timedOut = false;
  samples: Sample[] = [];
  /** per committed word: true = clean */
  wordOk: boolean[] = [];

  readonly difficulty: Difficulty;

  constructor(passage: string, difficulty: Difficulty = 'CADET') {
    this.difficulty = difficulty;
    this.words = passage.trim().split(/\s+/);
    this.totalChars = this.words.join(' ').length;
  }

  get current() { return this.typed[this.idx] ?? ''; }
  get warp() { return warpFor(this.streak); }
  get warpBonus() { return this.warpWeight ? this.warpSum / this.warpWeight : 1; }
  get status() { return this.breached ? 'HULL_BREACH' : 'COMPLETED'; }

  /** chars of the passage covered so far, counting committed words + correct prefix of current */
  get progress() {
    let n = 0;
    for (let i = 0; i < this.idx; i++) n += this.words[i].length + 1;
    const w = this.words[this.idx] ?? '';
    const cur = this.current;
    let k = 0;
    while (k < cur.length && k < w.length && cur[k] === w[k]) k++;
    return Math.min(1, (n + k) / this.totalChars);
  }

  /** errors sitting in the current (uncommitted) word */
  get pendingErrors() {
    const cur = this.current, w = this.words[this.idx] ?? '';
    let e = 0;
    for (let i = 0; i < cur.length; i++) if (cur[i] !== w[i]) e++;
    return e;
  }

  wpm(now = this.lastT) {
    if (this.startT === null) return 0;
    const min = Math.max(now - this.startT, 1000) / 60000; // clamp first second so the readout doesn't spike
    return this.correctChars / 5 / min;
  }

  score(now = this.lastT): ScoreParts {
    const bonus = this.done && !this.breached && !this.timedOut ? COMPLETION_BONUS[this.difficulty] : 0;
    return missionScore(this.wpm(now), this.hull, this.warpBonus, bonus);
  }

  /** returns 'typo' | 'ok' | 'commit' | 'ignored' so the UI can react */
  apply(t: number, key: string): 'typo' | 'ok' | 'commit' | 'ignored' {
    if (this.done) return 'ignored';
    if (this.startT === null) {
      if (key === ' ' || key === 'Backspace') return 'ignored';
      this.startT = t;
    }
    if (t < this.lastT) t = this.lastT;
    if (t - this.startT >= TIME_LIMIT_MS) { this.timeUp(); return 'ignored'; }
    this.lastT = t;
    const target = this.words[this.idx];

    if (key === 'Backspace') {
      if (!this.current) return 'ignored'; // committed words are locked: SPACE writes the log
      this.typed[this.idx] = this.current.slice(0, -1);
      return 'ok';
    }
    if (key === ' ') {
      if (!this.current) return 'ignored';
      this.keystrokes++;
      this.commit(t);
      return 'commit';
    }
    if ([...key].length !== 1) return 'ignored';
    if (this.current.length >= target.length + MAX_OVERTYPE) return 'ignored';

    this.keystrokes++;
    const pos = this.current.length;
    this.typed[this.idx] = this.current + key;
    const wrong = target[pos] !== key;
    if (wrong) { this.wrongKeystrokes++; this.dirty = true; }
    // last word auto-commits when typed exactly
    if (this.idx === this.words.length - 1 && this.current === target) { this.commit(t); return 'commit'; }
    return wrong ? 'typo' : 'ok';
  }

  /** clock ran out: the run ends at exactly the limit; the unfinished word earns nothing */
  timeUp() {
    if (this.done || this.startT === null) return;
    this.lastT = this.startT + TIME_LIMIT_MS;
    this.timedOut = true;
    this.done = true;
  }

  private commit(t: number) {
    const target = this.words[this.idx];
    const typed = this.current;
    const errors = countErrors(typed, target);
    const last = this.idx === this.words.length - 1;

    this.uncorrected += errors;
    this.hull = Math.max(0, this.hull - errors * HULL_DAMAGE_PER_ERROR);
    for (let i = 0; i < Math.min(typed.length, target.length); i++) if (typed[i] === target[i]) this.correctChars++;
    if (!last && typed === target) this.correctChars++; // the space

    const clean = errors === 0 && !this.dirty;
    this.wordOk.push(clean);
    this.streak = clean ? this.streak + 1 : 0;
    this.maxStreak = Math.max(this.maxStreak, this.streak);
    this.warpSum += this.warp * target.length;
    this.warpWeight += target.length;
    this.dirty = false;
    this.idx++;
    this.typed[this.idx] = '';

    if (this.hull <= 0) { this.breached = true; this.done = true; }
    else if (this.idx >= this.words.length) this.done = true;
    this.samples.push({ t: t - (this.startT ?? t), progress: this.progress, wpm: this.wpm(t), hull: this.hull, mult: this.warp });
  }
}

export function countErrors(typed: string, target: string) {
  let e = 0;
  const n = Math.max(typed.length, target.length);
  for (let i = 0; i < n; i++) if (typed[i] !== target[i]) e++;
  return e;
}

/** Server-side: replay a keystroke log and return the official result, or an error string. */
export function replay(passage: string, difficulty: Difficulty, events: unknown) {
  if (!Array.isArray(events) || events.length === 0) return { error: 'EMPTY LOG' } as const;
  if (events.length > passage.length * 4 + 50) return { error: 'LOG TOO LONG' } as const;
  const f = new Flight(passage, difficulty);
  let prev = -Infinity;
  for (const ev of events) {
    if (!Array.isArray(ev) || ev.length !== 2) return { error: 'BAD EVENT' } as const;
    const [t, k] = ev;
    if (typeof t !== 'number' || !Number.isFinite(t) || typeof k !== 'string' || k.length > 9) return { error: 'BAD EVENT' } as const;
    if (t < prev) return { error: 'CLOCK SKEW' } as const;
    prev = t;
    f.apply(t, k);
  }
  if (f.startT === null) return { error: 'EMPTY LOG' } as const;
  f.timeUp(); // stopping early never helps: an unfinished run is scored over the full 30 s
  const wpm = f.wpm();
  const rawWpm = f.correctChars / 5 / (Math.max(f.lastT - (f.startT ?? 0), 1) / 60000); // unclamped
  if (rawWpm > 320) return { error: 'VELOCITY IMPLAUSIBLE' } as const;
  return { flight: f, wpm, parts: f.score() } as const;
}
