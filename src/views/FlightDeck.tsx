import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Flight, TIME_LIMIT_MS, type FlightEvent } from '../../shared/engine.ts';
import type { Passage } from '../api.ts';
import { sfx } from '../sound.ts';
import { disintegrateText } from '../fx/dust.ts';
import { ghostAt, loadGhost, saveGhost, type Ghost } from '../fx/ghost.ts';
import Odometer from '../components/Odometer.tsx';
import StarChart from '../components/StarChart.tsx';
import Terminal from '../components/Terminal.tsx';
import TelemetryTape, { type TapePoint } from '../components/TelemetryTape.tsx';
import Debrief from './Debrief.tsx';
import PlayerForm, { type Started } from './PlayerForm.tsx';

const LY_PER_WPM = 0.42; // display unit only: "thrust" in light-years per minute
const BOOTH = 'booth';   // the ghost is this booth's best run, shared by every player at this screen

export type RunRecord = { passage: Passage; ticket: string; name: string; flight: Flight; events: FlightEvent[]; tape: TapePoint[]; ghostBeaten: boolean };
type Pop = { id: number; x: number; y: number; text: string; good: boolean };

export default function FlightDeck() {
  const [run, setRun] = useState<Started | null>(null);
  const ended = useRef<Flight | null>(null);
  const flightRef = useRef<Flight>(new Flight('standby'));
  const events = useRef<FlightEvent[]>([]);
  const tape = useRef<TapePoint[]>([]);
  const [version, setVersion] = useState(0);
  const [typoTick, setTypoTick] = useState(0);
  const [focused, setFocused] = useState(false);
  const [now, setNow] = useState(() => performance.now());
  const [lastKey, setLastKey] = useState(0);
  const [debrief, setDebrief] = useState<RunRecord | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const termRef = useRef<HTMLDivElement>(null);
  const [dusted, setDusted] = useState(false);
  // dopamine layer: streak pops at the cursor, warp callouts, a ghost of the booth's best run
  const [pops, setPops] = useState<Pop[]>([]);
  const [callout, setCallout] = useState<{ id: number; text: string } | null>(null);
  const ghost = useRef<Ghost | null>(null);
  const popId = useRef(0);
  const flight = flightRef.current;

  /** details accepted: load their random paragraph and arm the typing screen */
  const begin = useCallback((r: Started) => {
    flightRef.current = new Flight(r.passage.text, 'COMMANDER');
    events.current = []; tape.current = [];
    ghost.current = loadGhost(BOOTH, 0);
    setPops([]); setCallout(null); setDusted(false); setDebrief(null); setTypoTick(0);
    setRun(r); setVersion((v) => v + 1);
    requestAnimationFrame(() => input.current?.focus());
  }, []);
  /** back to the details form for the next person in the queue */
  const nextPlayer = useCallback(() => { setDebrief(null); setRun(null); }, []);

  const running = flight.startT !== null && !flight.done;

  // live telemetry clock + tape sampling
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const t = performance.now(), f = flightRef.current;
      setNow(t);
      if (f.startT !== null && t - f.startT >= TIME_LIMIT_MS) { f.timeUp(); setVersion((v) => v + 1); finish(f); return; }
      if (f.startT !== null) {
        const rel = t - f.startT;
        if (!tape.current.length || rel - tape.current.at(-1)!.t >= 400) tape.current.push({ t: rel, wpm: f.wpm(t), hull: f.hull });
      }
    }, 120);
    return () => clearInterval(id);
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = useCallback((f: Flight) => {
    if (ended.current === f) return;
    ended.current = f;
    if (f.breached) {
      sfx.breach();
      setTimeout(() => { if (flightRef.current === f) { disintegrateText(termRef.current, 1.25); setDusted(true); } }, 350);
    } else sfx.arrive();
    tape.current.push({ t: f.lastT - (f.startT ?? 0), wpm: f.wpm(), hull: f.hull });
    const ghostBeaten = saveGhost(BOOTH, 0, f);
    const rec = { passage: run!.passage, ticket: run!.ticket, name: run!.name, flight: f, events: [...events.current], tape: [...tape.current], ghostBeaten };
    setTimeout(() => { if (flightRef.current === f) setDebrief(rec); }, f.breached ? 2000 : 1900);
  }, [run]);

  const press = useCallback((key: string) => {
    const f = flightRef.current;
    if (f.done || !run) return;
    const t = Math.round(performance.now());
    const warpBefore = f.warp, hullBefore = f.hull;
    const term = termRef.current, cur = term?.querySelector('.cursor');
    const tr = term?.getBoundingClientRect(), cr = cur?.getBoundingClientRect();
    const res = f.apply(t, key);
    if (res === 'ignored') { if (f.done) { setVersion((v) => v + 1); finish(f); } return; }
    events.current.push([t, key]);
    if (res === 'typo') { sfx.typo(); setTypoTick((n) => n + 1); }
    else if (res === 'commit') sfx.space();
    else sfx.key();
    if (res === 'commit' && tr && cr) {
      const clean = f.wordOk.at(-1), lost = hullBefore - f.hull;
      const id = ++popId.current;
      setPops((p) => [...p.slice(-6), { id, x: cr.left - tr.left, y: cr.top - tr.top, text: clean ? `+${f.streak}` : lost ? `−${lost}%` : 'streak reset', good: !!clean }]);
      setTimeout(() => setPops((p) => p.filter((q) => q.id !== id)), 800);
    }
    if (f.warp > warpBefore || (f.warp === 5 && f.streak > 25 && f.streak % 10 === 0 && res === 'commit')) {
      sfx.warp(f.warp);
      const id = ++popId.current;
      setCallout({ id, text: f.warp === 5 && warpBefore === 5 ? `${f.streak} clean` : f.warp === 5 ? 'Hyperdrive 5×' : `Warp ${f.warp}×` });
      setTimeout(() => setCallout((c) => (c?.id === id ? null : c)), 1100);
    }
    setLastKey(t); setNow(t); setVersion((v) => v + 1);
    if (f.done) finish(f);
  }, [finish, run]);

  // one try per person: no restart keys. Backspace edits; ctrl/alt+backspace clears the word.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); return; }
    if (debrief || e.metaKey || (e.ctrlKey && e.key !== 'Backspace')) return;
    if (e.key === 'Backspace') {
      e.preventDefault();
      const n = e.ctrlKey || e.altKey ? flightRef.current.current.length : 1;
      for (let i = 0; i < n; i++) press('Backspace');
    }
  };
  const onInput = (e: React.FormEvent<HTMLInputElement>) => {
    const el = e.currentTarget, v = el.value;
    el.value = '';
    if (debrief) return;
    for (const ch of v) press(ch === ' ' ? ' ' : ch);
  };

  // any key anywhere arms the typing screen
  useEffect(() => {
    const h = () => {
      const el = document.activeElement;
      if (el === input.current || (el instanceof HTMLElement && el.closest('button, input, a, [role=dialog]'))) return;
      input.current?.focus();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const liveT = flight.done ? flight.lastT : now;
  const wpm = flight.wpm(liveT);
  const parts = flight.score(liveT);
  const elapsed = flight.startT === null ? 0 : liveT - flight.startT;
  const idle = performance.now() - lastKey > 900;
  const ghostP = ghost.current && flight.startT !== null ? ghostAt(ghost.current, elapsed) : null;
  const vsBest = ghostP === null ? null : Math.round((flight.progress - ghostP) * flight.words.length);

  if (!run) return (
    <section className="device relative p-7">
      <span className="sticker absolute -right-3 -top-4 z-10 rotate-6 text-sm">ONE TRY!</span>
      <PlayerForm onStart={begin} />
    </section>
  );

  return (
    <div className="flex flex-col gap-7">
      <TelemetryStrip score={parts.score} wpm={wpm} hull={flight.hull} pending={flight.pendingErrors} warp={flight.warp}
        left={TIME_LIMIT_MS - elapsed} warpBonus={flight.warpBonus} streak={flight.streak} />

      {/* ---------- the typing unit: the hero of the booth ---------- */}
      <section className="device relative p-7">
        <span className="sticker absolute -right-3 -top-4 z-10 rotate-6 text-sm">ONE TRY!</span>
        <div className="mb-4 flex items-center justify-between px-3">
          <h2 className="engrave condensed text-xl font-bold">{flight.startT === null ? `Hi ${run.name.split(' ')[0]}! Start Typing, the 30 s Clock Starts on Your First Key` : flight.timedOut ? 'Time’s Up!' : flight.done ? 'Landed' : 'Keep Going'}</h2>
          <span className="flex items-center gap-4">
            {vsBest !== null && !flight.done && (
              <span className={`font-mono text-xs font-bold tracking-widest ${vsBest >= 0 ? 'text-signal' : 'text-alert'}`}>
                {vsBest >= 0 ? `▲ ${vsBest} WORDS AHEAD OF THE BOOTH RECORD` : `▼ ${-vsBest} WORDS BEHIND THE BOOTH RECORD`}
              </span>
            )}
            <span className="label tabular-nums">word {Math.min(flight.idx + 1, flight.words.length)}/{flight.words.length}</span>
          </span>
        </div>
        <div className="screen px-12 pb-12 pt-10">
          <div ref={termRef} className="relative mx-auto max-w-[1500px]" style={{ visibility: dusted ? 'hidden' : 'visible' }}>
            <Terminal flight={flight} version={version} idle={idle && !running} />
            <AnimatePresence>
              {pops.map((p) => (
                // decorative: the same information is in the score strip

                <motion.span key={p.id} aria-hidden="true" className={`pointer-events-none absolute font-mono text-lg font-bold ${p.good ? 'text-signal' : 'text-alert'}`}
                  style={{ left: p.x, top: p.y - 8 }} initial={{ y: 0, opacity: 1, scale: 0.6 }} animate={{ y: -46, opacity: 0, scale: 1.15 }}
                  transition={{ duration: 0.8, ease: [0.2, 0.8, 0.3, 1] }}>{p.text}</motion.span>
              ))}
            </AnimatePresence>
          </div>
          <AnimatePresence>
            {callout && (
              <motion.div key={callout.id} aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[14px] border-2 border-signal"
                initial={{ opacity: 1 }} animate={{ opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.9, ease: 'easeOut' }} />
            )}
          </AnimatePresence>
          <AnimatePresence>
            {callout && (
              <motion.div key={'t' + callout.id} role="status" aria-live="polite" className="condensed pointer-events-none absolute right-8 top-4 text-4xl font-bold text-signal"
                initial={{ scale: 1.8, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
                transition={{ type: 'spring', stiffness: 600, damping: 22 }}>{callout.text}</motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {!focused && !debrief && (
              <motion.button initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }} transition={{ duration: 0.15 }}
                onClick={() => input.current?.focus()}
                className="absolute inset-0 flex items-center justify-center gap-4 bg-[#110F15]/60 font-mono text-sm tracking-widest">
                <span className="keycap-gold px-6 py-3 font-bold">CLICK TO PLAY</span>
                <span className="text-ink-2">or press any key</span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>
        <input ref={input} aria-label="Typing input" className="absolute h-px w-px opacity-0" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
          onKeyDown={onKeyDown} onInput={onInput} onPaste={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
      </section>

      {/* ---------- flight display under the typing unit ---------- */}
      <section className="device p-7">
        <div className="screen">
          <StarChart ghost={ghostP} sector={run.passage.scene} title="Your Flight" distanceAu={run.passage.distance_au} progress={flight.progress}
            warp={flight.warp} typoTick={typoTick} done={flight.done && !flight.timedOut} breached={flight.breached} running={running} />
          <TelemetryTape points={running || flight.done ? [...tape.current, ...(running && flight.startT !== null ? [{ t: now - flight.startT, wpm, hull: flight.hull }] : [])] : []} />
        </div>
      </section>

      <AnimatePresence>
        {debrief && <Debrief key="debrief" run={debrief} onNext={nextPlayer} />}
      </AnimatePresence>
    </div>
  );
}

type StripProps = { score: number; wpm: number; hull: number; pending: number; warp: number; streak: number; left: number; warpBonus: number };

function TelemetryStrip({ score, wpm, hull, pending, warp, streak, left, warpBonus }: StripProps) {
  const segs = 50, lit = Math.round(hull / 2), dmg = Math.min(lit, pending);
  const secs = Math.max(0, left) / 1000, hurry = secs <= 10;
  const hullLow = hull <= 30;
  return (
    <div className="device grid grid-cols-2 gap-4 p-6 md:grid-cols-[1.5fr_1fr_1.3fr_1fr_0.8fr]">
      <Cell label="Score" note="SPEED × ACCURACY">
        <Odometer value={score} digits={6} className="text-[46px] font-bold text-signal" />
      </Cell>
      <Cell label="Speed" note={`${(wpm * LY_PER_WPM).toFixed(1)} LY/MIN`}>
        <span className="flex items-baseline gap-2"><Odometer value={wpm} digits={3} className="text-[46px] font-bold" /><span className="label">WPM</span></span>
      </Cell>
      <Cell label="Hull" note={pending ? `−${pending * 2}% WHEN YOU HIT SPACE` : hullLow ? 'HULL CRITICAL' : 'ALL GOOD'} warn={hullLow || pending > 0}>
        <div className="flex items-end gap-3">
          <Odometer value={hull} digits={3} className={`text-[46px] font-bold ${hullLow ? 'text-alert' : ''}`} />
          <div className="mb-2 flex h-5 flex-1 gap-[2px]" aria-hidden>
            {Array.from({ length: segs }, (_, i) => (
              <span key={i} className={`flex-1 rounded-[1px] ${i >= lit ? 'bg-[#2A2630]' : i >= lit - dmg ? 'bg-alert' : hullLow ? 'bg-alert/70' : 'bg-cobalt'}`} />
            ))}
          </div>
        </div>
      </Cell>
      <Cell label="Warp" note={`AVG ×${warpBonus.toFixed(2)} · NEXT IN ${5 - (streak % 5)}`}>
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 100 28" className="h-8 w-28" aria-label={`Warp ${warp}`}>
            {[0, 1, 2, 3, 4].map((i) => (
              <motion.polygon key={i} points={`${i * 19},2 ${i * 19 + 10},2 ${i * 19 + 18},14 ${i * 19 + 10},26 ${i * 19},26 ${i * 19 + 8},14`}
                initial={false} animate={{ fill: i < warp ? (i >= 3 ? '#E6B54A' : '#EEE8F2') : '#34313B', scale: i === warp - 1 ? [1.35, 1] : 1 }}
                transition={{ duration: 0.25 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
            ))}
          </svg>
          <span className="font-mono text-2xl font-bold">{warp}×</span>
        </div>
      </Cell>
      <Cell label="Time Left" note={hurry ? 'HURRY!' : 'SECONDS'} warn={hurry}>
        <span className={`font-mono text-[46px] font-bold tabular-nums ${hurry ? 'text-alert' : 'text-signal'}`}>{secs.toFixed(1)}</span>
      </Cell>
    </div>
  );
}

function Cell({ label, note, warn, children }: { label: string; note: string; warn?: boolean; children: React.ReactNode }) {
  return (
    <div className="screen flex min-w-0 flex-col justify-between gap-1 px-5 py-3">
      <span className="label">{label}</span>
      <div className="font-mono">{children}</div>
      <span className={`font-mono text-[10px] tracking-widest ${warn ? 'text-alert' : 'text-ink-2'}`}>{note}</span>
    </div>
  );
}
