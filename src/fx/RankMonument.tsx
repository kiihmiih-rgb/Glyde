import { motion } from 'motion/react';
import type { CSSProperties, ReactNode } from 'react';
import type { BoardRow } from '../api.ts';
import Patch from '../components/Patch.tsx';
import FlipText from '../components/FlipText.tsx';

// 2.5D rank monument: CSS-3D extruded columns on a blueprint floor. Columns rise from the
// lowest rank up, the pilot's own column rises last, then the rank plate flips in.

const W = 74, D = 74, GAP = 30, MAX_H = 175, MIN_H = 36;
const PODIUM = [3, 1, 0, 2, 4]; // board indices, left to right: 4th, 2nd, 1st, 3rd, 5th

type Col = { row: BoardRow; rank: number; me: boolean };

// the player is found by their entry id, never by name: two players can share a name
export default function RankMonument({ rows, myId, sector }: { rows: BoardRow[]; myId: number; sector: string }) {
  const myIdx = rows.findIndex((r) => r.id === myId);
  const cols: Col[] = PODIUM.filter((i) => i < rows.length).map((i) => ({ row: rows[i], rank: i + 1, me: i === myIdx }));
  if (myIdx >= 5) cols.push({ row: rows[myIdx], rank: myIdx + 1, me: true });
  const top = Math.max(1, ...cols.map((c) => c.row.mission_score));
  // rise order: worst rank first, own column always last
  const order = [...cols].sort((a, b) => (a.me ? 1 : b.me ? -1 : b.rank - a.rank));
  const riseDelay = (c: Col) => 0.25 + order.indexOf(c) * 0.22;
  const finale = 0.25 + order.length * 0.22 + 0.5;
  const span = cols.length * (W + GAP) - GAP + (myIdx >= 5 ? GAP : 0);

  return (
    <div className="relative overflow-hidden border-b border-line bg-paper" style={{ height: 420 }}>
      <div className="chip absolute left-4 top-4 z-10 font-mono text-[11px] tracking-widest">
        RANK MONUMENT · {sector} · {rows.length} PILOTS
      </div>

      <div className="absolute inset-0" style={{ perspective: 1200, perspectiveOrigin: '50% 30%' }}>
        <motion.div className="absolute left-1/2 top-[74%] h-0 w-0" style={{ transformStyle: 'preserve-3d' }}
          initial={{ rotateX: -8, rotateY: -62, scale: 0.8 }}
          animate={{ rotateX: -24, rotateY: [-62, -28, -34], scale: 1 }}
          transition={{ duration: finale + 0.6, ease: [0.3, 0, 0.2, 1] }}>
          <Floor />
          {cols.map((c, i) => {
            const x = -span / 2 + i * (W + GAP) + (c.me && myIdx >= 5 ? GAP : 0) + W / 2;
            const h = MIN_H + (c.row.mission_score / top) * (MAX_H - MIN_H);
            return <Column key={c.row.id} col={c} x={x} h={h} delay={riseDelay(c)} />;
          })}
        </motion.div>
      </div>

      {myIdx >= 0 && (
        <motion.div className="absolute right-4 top-4 z-10 flex items-center overflow-hidden rounded-[2px] border border-signal/60 bg-paper"
          initial={{ y: -80 }} animate={{ y: 0 }} transition={{ delay: finale, type: 'spring', stiffness: 420, damping: 30 }}>
          <span className="flex items-center self-stretch bg-signal px-4 font-mono text-xs font-bold tracking-[0.2em] text-paper">YOUR RANK</span>
          <span className="px-4 py-2 font-mono text-3xl font-bold">
            <FlipText text={String(myIdx + 1).padStart(2, '0')} delay={finale + 0.1} />
          </span>
          <span className="flex items-center pr-5 font-mono text-xs tracking-widest text-ink-2">OF {rows.length}</span>
        </motion.div>
      )}
    </div>
  );
}

function Face({ style, children, className = '' }: { style: CSSProperties; children?: ReactNode; className?: string }) {
  return <div className={`absolute border border-line ${className}`} style={{ backfaceVisibility: 'hidden', ...style }}>{children}</div>;
}

function Column({ col, x, h, delay }: { col: Col; x: number; h: number; delay: number }) {
  const { row, rank, me } = col;
  const front = me ? 'bg-signal text-paper' : rank === 1 ? 'bg-cobalt text-ink' : 'bg-paper-2 text-ink';
  return (
    <div className="absolute" style={{ transformStyle: 'preserve-3d', transform: `translate3d(${x}px, 0, 0)` }}>
      {/* the extruded box: grows upward from the floor (y = 0) */}
      <motion.div className="absolute" style={{ left: -W / 2, bottom: 0, width: W, transformStyle: 'preserve-3d' }}
        initial={{ height: 0 }} animate={{ height: h }} transition={{ delay, type: 'spring', stiffness: me ? 140 : 190, damping: me ? 11 : 18 }}>
        <Face className={`flex flex-col items-center justify-between py-2 ${front}`} style={{ inset: 0, transform: `translateZ(${D / 2}px)` }}>
          <span className="condensed text-3xl font-black leading-none">{String(rank).padStart(2, '0')}</span>
          <span className="font-mono text-[9px] tracking-wider">{row.mission_score}</span>
        </Face>
        <Face className="bg-paper-3" style={{ inset: 0, transform: `rotateY(180deg) translateZ(${D / 2}px)` }} />
        <Face className={`hatch ${me ? 'bg-[#B48A33] text-paper/40' : 'bg-paper-3 text-ink/15'}`} style={{ top: 0, bottom: 0, left: (W - D) / 2, width: D, transform: `rotateY(90deg) translateZ(${W / 2}px)` }} />
        <Face className={me ? 'bg-[#8F6E28]' : 'bg-plum'} style={{ top: 0, bottom: 0, left: (W - D) / 2, width: D, transform: `rotateY(-90deg) translateZ(${W / 2}px)` }} />
        <Face className={me ? 'bg-[#F2CD78]' : 'bg-[#5C5266]'} style={{ left: 0, top: -D / 2, width: W, height: D, transform: 'rotateX(90deg)' }} />

        {/* spinning medallion on a mast */}
        <div className="absolute left-1/2" style={{ top: 0, transformStyle: 'preserve-3d' }}>
          <div className="absolute bg-ink-2" style={{ left: -1, top: -34, width: 2, height: 34 }} />
          <div className="medallion absolute" style={{ left: -26, top: -86, width: 52, height: 52, transformStyle: 'preserve-3d', animationDelay: `${-rank * 0.7}s` }}>
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="absolute inset-[3px] rounded-full bg-[#C9963A]" style={{ transform: `translateZ(${-1 - i}px)` }} />
            ))}
            <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', transform: 'translateZ(0.5px)' }}><Patch seed={row.patch_seed} size={52} /></div>
            <div className="absolute inset-[3px] flex items-center justify-center rounded-full bg-signal font-mono text-[8px] font-bold tracking-widest text-paper"
              style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg) translateZ(7.5px)' }}>{String(rank).padStart(2, '0')}</div>
          </div>
        </div>
      </motion.div>

      {/* callsign painted on the floor in front of the column */}
      <motion.div className="absolute whitespace-nowrap font-mono text-[10px] font-bold tracking-widest"
        style={{ left: -W / 2, width: W + 40, top: 0, transform: `rotateX(90deg) translateY(${D / 2 + 10}px) translateZ(1px)`, transformOrigin: '0 0' }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: delay + 0.2 }}>
        <span className={me ? 'bg-signal px-1 text-paper' : ''}>{row.callsign}</span>
      </motion.div>
    </div>
  );
}

function Floor() {
  const size = 900;
  return (
    <div className="absolute" style={{
      left: -size / 2, top: -size / 2, width: size, height: size, transform: 'rotateX(90deg)',
      backgroundImage: 'linear-gradient(rgba(136,118,148,.28) 1px, transparent 1px), linear-gradient(90deg, rgba(136,118,148,.28) 1px, transparent 1px)',
      backgroundSize: '26px 26px',
      maskImage: 'radial-gradient(circle, #000 35%, transparent 70%)',
    }} />
  );
}
