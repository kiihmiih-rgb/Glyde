import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import Hyperspace from './Hyperspace.tsx';
import { reducedMotion } from './dust.ts';

// 5-second title sequence. Any key or click skips.
//  0.0  gold cursor blinks, "KREO PRESENTS" types out
//  0.9  ship launches along a curved purple trajectory
//  2.0  hyperspace jump
//  3.1  "glyde" types in letter by letter, tagline under it
//  4.4  the screen lifts away with the Kreo swept corner, revealing the game
const T = { presents: 0, launch: 900, jump: 2000, title: 3100, exit: 4400, done: 5000 };
const WORD = 'glyde';
const PRESENTS = 'KREO PRESENTS';
const ARC = 'M 200 480 C 420 120, 820 80, 1260 200';
const ease = (x: number) => 1 - (1 - x) ** 3;

export default function Intro({ onDone }: { onDone: () => void }) {
  const [t, setT] = useState(0);
  const [leaving, setLeaving] = useState(false);
  // detached path just for geometry: ship position is computed from the intro clock, not SMIL
  const arc = useMemo(() => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', ARC);
    return { p, len: p.getTotalLength() };
  }, []);

  useEffect(() => {
    if (reducedMotion()) { onDone(); return; }
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      const now = performance.now() - start;
      setT(now);
      if (now >= T.exit) setLeaving(true);
      if (now >= T.done) return onDone();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const skip = (e: Event) => { e.preventDefault(); setLeaving(true); setTimeout(onDone, 600); };
    window.addEventListener('keydown', skip, { once: true });
    window.addEventListener('pointerdown', skip, { once: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', skip); window.removeEventListener('pointerdown', skip); };
  }, [onDone]);

  const phase = t < T.launch ? 0 : t < T.jump ? 1 : t < T.title ? 2 : 3;
  const hyper = phase === 0 ? 0.08 : phase === 1 ? 0.55 : phase === 2 ? 1 : 0.15;
  const launch = ease(Math.min(1, Math.max(0, (t - T.launch) / (T.jump - T.launch))));
  const at = launch * arc.len, pa = arc.p.getPointAtLength(at), pb = arc.p.getPointAtLength(Math.min(arc.len, at + 2));
  const ship = { x: pa.x, y: pa.y, a: (Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180) / Math.PI };
  const presentsChars = Math.min(PRESENTS.length, Math.floor((t - 150) / 45));
  const wordChars = phase === 3 ? Math.min(WORD.length, Math.floor((t - T.title) / 110) + 1) : 0;

  return (
    <AnimatePresence>
      {!leaving && (
        <motion.div key="intro" className="fixed inset-0 z-[100] overflow-hidden bg-paper" style={{ borderBottomRightRadius: 0 }}
          exit={{ y: '-100%', borderBottomRightRadius: 160 }} transition={{ duration: 0.55, ease: [0.7, 0, 0.2, 1] }}
          aria-hidden="true">
          <Hyperspace intensity={hyper} vx={600} vy={230} rate={3} />

          {/* 0.0 - KREO PRESENTS, typed with a gold block cursor */}
          {phase === 0 && (
            <div className="absolute inset-0 flex items-center justify-center font-mono text-sm tracking-[0.4em] text-ink-2">
              <span>{PRESENTS.slice(0, Math.max(0, presentsChars))}</span>
              <span className="ml-1 inline-block h-5 w-3 bg-signal" style={{ opacity: Math.floor(t / 180) % 2 ? 1 : 0.2 }} />
            </div>
          )}

          {/* 0.9 - launch arc */}
          {phase === 1 && (
            <svg viewBox="0 0 1200 600" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
              <circle cx="120" cy="720" r="300" fill="#25232B" stroke="#3A3642" strokeWidth="2" />
              <path d={ARC} fill="none" stroke="#887694" strokeWidth="3" strokeDasharray={`${arc.len * launch} ${arc.len}`} />
              <g transform={`translate(${ship.x} ${ship.y}) rotate(${ship.a})`}>
                <polygon points="-16,-7 -16,7 -70,0" fill="#E6B54A" />
                <polygon points="-16,-9 10,-9 22,0 10,9 -16,9" fill="#1C1B20" stroke="#EEE8F2" strokeWidth="2" />
                <rect x="-12" y="-9" width="6" height="18" fill="#E6B54A" />
                <circle cx="9" cy="0" r="3" fill="#887694" />
              </g>
            </svg>
          )}

          {/* 3.1 - title */}
          {phase === 3 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="flex items-end">
                {[...WORD].map((ch, i) => (
                  <motion.span key={i} className={`condensed text-[clamp(96px,16vw,240px)] font-bold lowercase leading-none tracking-[-0.04em] ${i >= 3 ? 'text-signal' : 'text-ink'}`}
                    initial={{ y: 60, opacity: 0 }} animate={i < wordChars ? { y: 0, opacity: 1 } : {}} transition={{ type: 'spring', stiffness: 700, damping: 26 }}>
                    {ch}
                  </motion.span>
                ))}
                {wordChars < WORD.length && <span className="mb-[0.1em] ml-2 inline-block h-[0.8em] w-[0.12em] bg-signal text-[clamp(96px,16vw,240px)]" />}
              </div>
              <motion.div className="mt-6 flex items-center gap-4 font-mono text-xs tracking-[0.35em] text-ink-2"
                initial={{ opacity: 0, y: 10 }} animate={wordChars >= WORD.length ? { opacity: 1, y: 0 } : {}}>
                <span className="bg-signal px-2 py-0.5 font-bold text-paper">KREO</span>
                TYPE FAST · FLY FAR
              </motion.div>
            </div>
          )}

          <div className="absolute bottom-6 right-8 font-mono text-[10px] tracking-[0.3em] text-ink-2/60">PRESS ANY KEY TO SKIP</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
