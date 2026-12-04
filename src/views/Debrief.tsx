import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, type BoardRow, type EntryResult } from '../api.ts';
import { disintegrateSvg } from '../fx/dust.ts';
import RankMonument from '../fx/RankMonument.tsx';
import { confetti } from '../fx/confetti.ts';
import { sceneFor } from '../scenes.ts';
import { sfx } from '../sound.ts';
import Odometer from '../components/Odometer.tsx';
import type { RunRecord } from './FlightDeck.tsx';

const drawer = { type: 'spring', stiffness: 420, damping: 38, mass: 0.9 } as const;
const num = new Intl.NumberFormat();

export default function Debrief({ run, onNext }: { run: RunRecord; onNext: () => void }) {
  const { flight: f } = run;
  const parts = f.score();
  const accuracy = f.keystrokes ? ((f.keystrokes - f.wrongKeystrokes) / f.keystrokes) * 100 : 0;
  const [state, setState] = useState<'sending' | 'saved' | 'dupe' | 'error'>('sending');
  const [err, setErr] = useState('');
  const [result, setResult] = useState<EntryResult | null>(null);
  const [dupe, setDupe] = useState<{ rank: number; score: number } | null>(null);
  const [board, setBoard] = useState<BoardRow[] | null>(null);
  const [field, setField] = useState<BoardRow[] | null>(null);
  const replayRef = useRef<HTMLDivElement>(null);

  // where this run would land before they even type their name: the reason to hand over details
  useEffect(() => { api.board().then((d) => setField(d.rows)).catch(() => {}); }, []);
  const rivals = (field ?? []).filter((r) => r.mission_score > parts.score);
  const place = rivals.length + 1, next = rivals.at(-1);
  useEffect(() => {
    if (field && !f.breached && (place <= 3 || run.ghostBeaten)) {
      const id = setTimeout(() => confetti(innerWidth * 0.72, innerHeight * 0.4), 500);
      return () => clearTimeout(id);
    }
  }, [field]); // eslint-disable-line react-hooks/exhaustive-deps

  // details were given before the run, so the score saves itself as soon as the drawer opens
  const save = async () => {
    setErr(''); setState('sending'); sfx.transmit();
    try {
      const res = await api.submit({ ticket: run.ticket, events: run.events });
      setResult(res); setState('saved');
      const b = await api.board().catch(() => null);
      if (b) { await disintegrateSvg(replayRef.current?.querySelector('svg') ?? null); setBoard(b.rows); }
      if (res.rank <= 3) confetti(innerWidth * 0.3, innerHeight * 0.4, 220);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && typeof e.data.rank === 'number') { setDupe({ rank: e.data.rank, score: Number(e.data.score) }); setState('dupe'); }
      else { setErr((e as Error).message); setState('error'); }
    }
  };
  const once = useRef(false);
  useEffect(() => { if (!once.current) { once.current = true; save(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <motion.div className="fixed inset-0 z-30 bg-[#2A1F33]/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} />
      <motion.div role="dialog" aria-label="Your results" className="device fixed inset-x-6 bottom-4 top-6 z-40 overflow-auto overscroll-contain p-8"
        initial={{ y: '110%' }} animate={{ y: 0 }} exit={{ y: '110%' }} transition={drawer}>
        <div className="mb-5 flex items-center gap-4 px-2">
          <h2 className="condensed engrave text-balance text-3xl font-bold">{f.breached ? 'Hull Breach!' : f.timedOut ? 'Time’s Up!' : 'You Landed!'}</h2>
          <span className={`sticker -rotate-3 text-sm ${f.breached ? '!bg-alert' : ''}`}>{f.breached ? 'SO CLOSE' : (result?.rank ?? place) === 1 && (result || field) ? 'NEW #1' : `#${result?.rank ?? place} RIGHT NOW`}</span>
          {run.ghostBeaten && <span className="sticker rotate-2 text-sm">BOOTH RECORD</span>}
        </div>

        <div className="grid gap-6 lg:grid-cols-[7fr_5fr]">
          <div className="screen">
            {board
              ? <RankMonument rows={board} myId={result?.id ?? -1} sector="LEADERBOARD" />
              : <div ref={replayRef}><FlightReplay run={run} /></div>}
          </div>

          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 gap-4">
              <div className="screen p-5">
                <div className="label">Speed</div>
                <div className="flex items-baseline gap-2"><Odometer value={f.wpm()} digits={3} stiffness={90} className="font-mono text-[64px] font-bold" /><span className="label">WPM</span></div>
              </div>
              <div className="screen p-5">
                <div className="label">Accuracy</div>
                <div className="font-mono text-[64px] font-bold leading-none tabular-nums">{accuracy.toFixed(0)}<span className="text-3xl text-ink-2">%</span></div>
              </div>
            </div>
            <div className="screen flex items-end justify-between p-5">
              <div>
                <div className="label">Score</div>
                {field && !f.breached && next && <div className="mt-1 break-words font-mono text-sm text-ink-2"><span className="font-bold text-signal">{num.format(next.mission_score - parts.score + 1)}</span> more would beat {next.callsign} for #{place - 1}</div>}
              </div>
              <Odometer value={parts.score} digits={6} stiffness={90} className="font-mono text-[48px] font-bold text-signal" />
            </div>

            {state === 'saved' && result ? (
              <motion.div className="screen p-6" aria-live="polite" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                <div className="label">Saved · verified</div>
                <h3 className="condensed mt-2 text-4xl font-bold">You’re <span className="text-signal">#{num.format(result.rank)}</span> of {num.format(result.total)}</h3>
                <p className="mt-2 text-ink-2">We’ll contact the winners using the details you gave. Thanks for playing!</p>
                <button onClick={onNext} className="keycap-gold mt-5 w-full py-4 font-mono text-base font-bold uppercase tracking-[0.2em]">Next Player →</button>
              </motion.div>
            ) : state === 'dupe' && dupe ? (
              <div className="screen p-6" aria-live="polite">
                <h3 className="condensed text-3xl font-bold text-alert">You’ve Already Played Before</h3>
                <p className="mt-2 text-ink-2">Your phone number or email is already on the board, and it’s one try per person. Your saved score is <b className="text-ink">{num.format(dupe.score)}</b>, ranked <b className="text-signal">#{num.format(dupe.rank)}</b>.</p>
                <button onClick={onNext} className="keycap-gold mt-5 w-full py-4 font-mono text-base font-bold uppercase tracking-[0.2em]">Next Player →</button>
              </div>
            ) : state === 'error' ? (
              <div className="screen p-6" role="alert">
                <h3 className="condensed text-3xl font-bold text-alert">Couldn’t Save Your Score</h3>
                <p className="mt-2 text-ink-2">{err}</p>
                <div className="mt-5 flex gap-3">
                  <button onClick={save} className="keycap-gold flex-1 py-4 font-mono text-base font-bold uppercase tracking-[0.2em]">Try Again</button>
                  <button onClick={onNext} className="keycap px-5 font-mono text-xs uppercase tracking-widest">Next Player</button>
                </div>
              </div>
            ) : (
              <div className="screen p-6" aria-live="polite" aria-busy="true">
                <div className="label">Saving your score…</div>
                <h3 className="condensed mt-2 text-3xl font-bold">Hang tight, {run.name.split(' ')[0]}</h3>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </>
  );
}

function FlightReplay({ run }: { run: RunRecord }) {
  const { flight: f, passage } = run;
  const scene = sceneFor(passage.scene);
  const { len, marks } = useMemo(() => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', scene.path);
    const L = p.getTotalLength();
    return { len: L, marks: f.samples.map((s, i) => { const pt = p.getPointAtLength(s.progress * L); return { x: pt.x, y: pt.y, ok: f.wordOk[i], p: s.progress, mult: s.mult }; }) };
  }, [f, scene.path]);
  return (
    <div className="relative">
      <svg viewBox="0 0 1200 460" className="block aspect-[1200/460] w-full" preserveAspectRatio="xMidYMid slice">
        <path d={scene.path} fill="none" stroke="#EEE8F2" strokeWidth="1" strokeDasharray="1 5" />
        <circle cx={scene.origin.x} cy={scene.origin.y} r={Math.min(scene.origin.r, 60)} fill="none" stroke="#EEE8F2" />
        <circle cx={scene.dest.x} cy={scene.dest.y} r={Math.min(scene.dest.r, 80)} fill="none" stroke="#EEE8F2" strokeDasharray="4 4" />
        {len > 0 && (
          <motion.path d={scene.path} fill="none" stroke="#887694" strokeWidth="3" strokeDasharray={`${len} ${len}`}
            initial={{ strokeDashoffset: len }} animate={{ strokeDashoffset: len * (1 - f.progress) }} transition={{ duration: 1.8, ease: [0.5, 0, 0.2, 1], delay: 0.3 }} />
        )}
        {marks.map((m, i) => (
          <motion.g key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + m.p * 1.8, type: 'spring', stiffness: 600, damping: 20 }}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
            {m.ok
              ? <rect x={m.x - 3} y={m.y - 3} width={6} height={6} fill={m.mult >= 4 ? '#E6B54A' : '#EEE8F2'} />
              : <g stroke="#E07A86" strokeWidth="2.4"><line x1={m.x - 6} y1={m.y - 6} x2={m.x + 6} y2={m.y + 6} /><line x1={m.x + 6} y1={m.y - 6} x2={m.x - 6} y2={m.y + 6} /></g>}
          </motion.g>
        ))}
      </svg>
      <div className="chip absolute left-4 top-4 font-mono text-[11px] tracking-widest">YOUR FLIGHT · ■ CLEAN WORD · <span className="text-alert">✕ MISTAKE</span></div>
    </div>
  );
}
