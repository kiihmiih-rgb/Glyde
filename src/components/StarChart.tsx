import { motion } from 'motion/react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { rng } from './Patch.tsx';
import { sceneFor, type Scene } from '../scenes.ts';
import Hyperspace from '../fx/Hyperspace.tsx';

const W = 1200, H = 460;
const ALERT = '#E07A86';
const INK = '#EEE8F2', PAPER = '#1C1B20', SIGNAL = '#E6B54A', COBALT = '#887694';

type Props = {
  sector: string; title: string; distanceAu: number;
  progress: number; warp: number; typoTick: number; done: boolean; breached: boolean; running: boolean;
  /** short strip under the typing area: the chart supports the typing, it doesn't lead */
  compact?: boolean;
  /** progress of your personal-best ghost, null when there is none */
  ghost?: number | null;
};

export default function StarChart({ sector, title, distanceAu, progress, warp, typoTick, done, breached, running, compact, ghost = null }: Props) {
  const ghostRef = useRef<SVGGElement>(null);
  const ghostTarget = useRef<number | null>(ghost);
  ghostTarget.current = ghost;
  const ghostShown = useRef(0);
  const scene = sceneFor(sector);
  const pathRef = useRef<SVGPathElement>(null);
  const shipRef = useRef<SVGGElement>(null);
  const maskRef = useRef<SVGPathElement>(null);
  const readRef = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const target = useRef(progress);
  target.current = progress;
  const [hits, setHits] = useState<{ id: number; x: number; y: number }[]>([]);
  const [shake, setShake] = useState(0);

  // New sector: snap ship to start.
  useEffect(() => { shown.current = 0; }, [sector]);

  // One rAF loop eases the ship toward the true progress; no React renders per frame.
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const p = pathRef.current;
      if (p) {
        const len = p.getTotalLength();
        shown.current += (target.current - shown.current) * 0.14;
        if (Math.abs(target.current - shown.current) < 1e-4) shown.current = target.current;
        const at = shown.current * len;
        const a = p.getPointAtLength(at), b = p.getPointAtLength(Math.min(len, at + 2)), c = p.getPointAtLength(Math.max(0, at - 2));
        const ang = (Math.atan2(b.y - c.y, b.x - c.x) * 180) / Math.PI;
        shipRef.current?.setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${ang})`);
        const gt = ghostTarget.current;
        if (ghostRef.current) {
          if (gt === null) ghostRef.current.setAttribute('opacity', '0');
          else {
            ghostShown.current += (gt - ghostShown.current) * 0.14;
            const gl = ghostShown.current * len, ga = p.getPointAtLength(gl), gb = p.getPointAtLength(Math.min(len, gl + 2));
            ghostRef.current.setAttribute('opacity', '1');
            ghostRef.current.setAttribute('transform', `translate(${ga.x} ${ga.y}) rotate(${(Math.atan2(gb.y - ga.y, gb.x - ga.x) * 180) / Math.PI})`);
          }
        }
        maskRef.current?.setAttribute('stroke-dasharray', `${at} ${len + 10}`);
        if (readRef.current) readRef.current.textContent = `X ${(a.x / 50).toFixed(2).padStart(5, '0')}  Y ${(a.y / 50).toFixed(2).padStart(5, '0')}  HDG ${(((ang % 360) + 360) % 360).toFixed(1).padStart(5, '0')}°`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Typo: micro-meteorite strike at the ship's current position.
  useEffect(() => {
    if (!typoTick || !pathRef.current) return;
    const p = pathRef.current, pt = p.getPointAtLength(shown.current * p.getTotalLength());
    const id = typoTick;
    setHits((h) => [...h.slice(-5), { id, x: pt.x, y: pt.y }]);
    setShake((s) => s + 1);
    const t = setTimeout(() => setHits((h) => h.filter((x) => x.id !== id)), 700);
    return () => clearTimeout(t);
  }, [typoTick]);

  // hyperspace: streaks at warp 4-5, full jump for ~1.6s on arrival, then a calm cruise
  const [jumping, setJumping] = useState(false);
  useEffect(() => {
    if (!done || breached) return setJumping(false);
    setJumping(true);
    const t = setTimeout(() => setJumping(false), 1700);
    return () => clearTimeout(t);
  }, [done, breached]);
  const hyper = breached ? 0 : jumping ? 1 : done ? 0.18 : running ? (warp >= 5 ? 0.32 : warp >= 4 ? 0.14 : 0) : 0;

  const plumeScale = 0.55 + warp * 0.32;
  const au = progress * distanceAu;

  return (
    <div className="relative bg-paper select-none">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={`block w-full ${compact ? 'h-[26vh] min-h-[180px]' : 'aspect-[1200/460] max-h-[46vh]'}`} aria-label={`Trajectory plot for ${title}`}>
        <defs>
          <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke={INK} strokeWidth="1" />
          </pattern>
          <pattern id="hatch-c" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
            <line x1="0" y1="0" x2="0" y2="4" stroke={COBALT} strokeWidth="0.8" />
          </pattern>
          <pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="0.9" fill={INK} />
          </pattern>
          <mask id="trail-mask" maskUnits="userSpaceOnUse">
            <path ref={maskRef} d={scene.path} fill="none" stroke="#fff" strokeWidth="20" strokeDasharray="0 99999" />
          </mask>
        </defs>

        <g style={{ transform: `translateX(${-progress * 36}px)`, transition: 'transform .6s cubic-bezier(.2,.8,.2,1)' }}>
          <Starfield seed={sector} />
        </g>
        <Decor scene={scene} key={sector + '-decor'} />

        {/* planned trajectory draws itself in like a plotter pen */}
        <motion.path key={sector} d={scene.path} fill="none" stroke={INK} strokeWidth="1" strokeDasharray="1 5" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: [0.6, 0, 0.2, 1] }} />
        <path ref={pathRef} d={scene.path} fill="none" stroke="none" />
        <PathTicks scene={scene} distanceAu={distanceAu} />
        {/* flown trail: dashed cobalt vector revealed by the mask */}
        <path d={scene.path} fill="none" stroke={COBALT} strokeWidth="2.4" strokeDasharray="10 6" mask="url(#trail-mask)" />

        {/* personal-best ghost: outline only, so it reads as a target, not a second player */}
        <g ref={ghostRef} opacity="0" pointerEvents="none">
          <polygon points="-16,-9 10,-9 22,0 10,9 -16,9" fill="none" stroke={COBALT} strokeWidth="1.6" strokeDasharray="3 2" />
          <text x="-14" y="-16" fontFamily="JetBrains Mono Variable" fontSize="10" fill={COBALT} letterSpacing="1.5">BEST</text>
        </g>
        <g ref={shipRef} transform="translate(-100 -100)">
          {!breached && (
            <g key={shake} className={shake ? 'shake' : ''}>
              <g style={{ transform: `scaleX(${plumeScale})`, transformBox: 'fill-box', transformOrigin: '100% 50%', transition: 'transform .25s cubic-bezier(.3,1.5,.5,1)' }}>
                <g key={'p' + shake} className={`plume ${shake ? 'sputter' : ''}`} style={{ ['--flick' as string]: `${0.26 - warp * 0.035}s` }}>
                  <polygon points="-16,-7 -16,7 -64,0" fill={SIGNAL} opacity={running || done ? 1 : 0.25} />
                  <polygon points="-16,-4 -16,4 -44,0" fill={PAPER} />
                  <polygon points="-16,-1.6 -16,1.6 -34,0" fill={warp >= 4 ? COBALT : INK} />
                  {warp >= 3 && <><line x1="-20" y1="-11" x2="-58" y2="-11" stroke={INK} strokeWidth="1" strokeDasharray="6 4" /><line x1="-20" y1="11" x2="-58" y2="11" stroke={INK} strokeWidth="1" strokeDasharray="6 4" /></>}
                </g>
              </g>
              <Ship />
            </g>
          )}
          {breached && <Debris />}
        </g>

        {hits.map((h) => (
          <g key={h.id} transform={`translate(${h.x} ${h.y})`}>
            <g className="strike">
              <line x1="-14" y1="-12" x2="0" y2="0" stroke={INK} strokeWidth="1.6" />
              <circle r="2" fill={ALERT} />
            </g>
            <motion.circle r={4} fill="none" stroke={ALERT} strokeWidth="1.5" initial={{ r: 2, opacity: 1 }} animate={{ r: 22, opacity: 0 }} transition={{ duration: 0.5, delay: 0.22 }} />
          </g>
        ))}

        {done && !breached && <Stamp x={W - 250} y={H - 120} text="ARRIVED" sub={`${sector} · ${distanceAu} AU`} color={SIGNAL} />}
        {breached && <Stamp x={W / 2 - 160} y={H / 2 - 50} text="HULL BREACH" sub="MISSION ABORTED" color={ALERT} />}
      </svg>

      <Hyperspace intensity={hyper} vx={scene.dest.x} vy={scene.dest.y} />
      {warp >= 5 && running && (
        <div className="pointer-events-none absolute right-4 top-14 rounded-[2px] bg-signal px-3 py-1 font-mono text-[11px] font-bold tracking-[0.2em] text-paper">HYPERDRIVE ENGAGED</div>
      )}

      {/* plate furniture */}
      <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-3">
        <span className={`condensed font-semibold ${compact ? 'text-base' : 'text-2xl'}`}>{title}</span>
      </div>
      <div className="chip pointer-events-none absolute right-4 top-4 font-mono text-[11px] tracking-wider text-ink-2">
        <span ref={readRef}>X 00.00  Y 00.00  HDG 000.0°</span>
      </div>
      <div className="chip pointer-events-none absolute bottom-4 left-4 gap-3 font-mono text-[11px]">
        <span className="label">RANGE</span>
        <span className="tabular-nums">{au.toFixed(2).padStart(6, '0')} / {distanceAu} AU</span>
        <span className="label">WARP</span>
        <span className="tabular-nums text-signal">{warp}×</span>
      </div>
    </div>
  );
}


const Starfield = memo(function Starfield({ seed }: { seed: string }) {
  const stars = useMemo(() => {
    const r = rng('stars:' + seed);
    return Array.from({ length: 170 }, () => ({ x: r() * (W + 60), y: r() * H, m: r() }));
  }, [seed]);
  const bright = stars.filter((s) => s.m > 0.94);
  return (
    <g>
      {stars.map((s, i) => s.m > 0.94
        ? <g key={i} transform={`translate(${s.x} ${s.y})`} stroke={INK} strokeWidth="1"><line x1="-5" x2="5" /><line y1="-5" y2="5" /></g>
        : <circle key={i} cx={s.x} cy={s.y} r={0.5 + s.m * 1.3} fill={INK} opacity={0.35 + s.m * 0.5} />)}
      <polyline points={bright.slice(0, 5).map((s) => `${s.x},${s.y}`).join(' ')} fill="none" stroke={INK} strokeWidth="0.6" strokeDasharray="2 3" opacity="0.6" />
    </g>
  );
});

function Body({ b, fill = 'url(#hatch)', label = true }: { b: { x: number; y: number; r: number; name: string }; fill?: string; label?: boolean }) {
  return (
    <g>
      <circle cx={b.x} cy={b.y} r={b.r} fill={PAPER} stroke={INK} strokeWidth="1.5" />
      <circle cx={b.x} cy={b.y} r={b.r} fill={fill} opacity="0.55" />
      {label && (
        <g fontFamily="JetBrains Mono Variable" fontSize="10" fill={INK}>
          <line x1={b.x} y1={b.y - b.r - 4} x2={b.x} y2={b.y - b.r - 18} stroke={INK} />
          <text x={b.x + 4} y={b.y - b.r - 10} letterSpacing="1.5">{b.name}</text>
        </g>
      )}
    </g>
  );
}

function Decor({ scene }: { scene: Scene }) {
  const { origin: o, dest: d } = scene;
  const draw = (delay = 0) => ({ initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: 1.2, delay, ease: [0.6, 0, 0.2, 1] as const } });
  switch (scene.decor) {
    case 'earth':
      return (
        <g>
          <circle cx={o.x} cy={o.y} r={o.r} fill={PAPER} stroke={INK} strokeWidth="2" />
          <circle cx={o.x} cy={o.y} r={o.r} fill="url(#hatch-c)" opacity="0.7" />
          {[30, 70, 120].map((k, i) => <motion.circle key={k} cx={o.x} cy={o.y} r={o.r + k} fill="none" stroke={INK} strokeWidth="0.8" strokeDasharray="4 6" {...draw(i * 0.1)} />)}
          <text x="40" y="440" fontFamily="JetBrains Mono Variable" fontSize="10" letterSpacing="2" fill={INK}>EARTH · LAUNCH COMPLEX</text>
          <motion.circle cx={d.x} cy={d.y} r={d.r} fill="none" stroke={COBALT} strokeWidth="1.5" strokeDasharray="3 3" {...draw(0.3)} />
          <Body b={{ ...d, r: 4 }} fill={COBALT} />
        </g>
      );
    case 'moon':
      return (
        <g>
          <Body b={o} fill="url(#hatch-c)" />
          <motion.ellipse cx={(o.x + d.x) / 2} cy={(o.y + d.y) / 2} rx="470" ry="120" transform={`rotate(-8 ${(o.x + d.x) / 2} ${(o.y + d.y) / 2})`} fill="none" stroke={INK} strokeWidth="0.6" strokeDasharray="2 6" {...draw()} />
          <Body b={d} fill="url(#dots)" />
          {[[-12, -8, 7], [10, 12, 5], [14, -14, 4]].map(([x, y, r], i) => <circle key={i} cx={d.x + x} cy={d.y + y} r={r} fill="none" stroke={INK} strokeWidth="1" />)}
        </g>
      );
    case 'belt': {
      const r = rng('belt');
      const rocks = Array.from({ length: 46 }, () => {
        const x = 330 + r() * 520, y = 40 + r() * 380, s = 3 + r() * 11, n = 6;
        const pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; const rr = s * (0.6 + r() * 0.5); return `${x + Math.cos(a) * rr},${y + Math.sin(a) * rr}`; }).join(' ');
        return { pts, solid: r() > 0.6 };
      });
      return (
        <g>
          <rect x="330" y="20" width="520" height="420" fill="url(#dots)" opacity="0.12" />
          <text x="336" y="36" fontFamily="JetBrains Mono Variable" fontSize="10" letterSpacing="2" fill={INK}>MAIN BELT · DEBRIS DENSITY HIGH</text>
          {rocks.map((k, i) => <polygon key={i} points={k.pts} fill={k.solid ? INK : PAPER} stroke={INK} strokeWidth="1" />)}
          <Body b={o} fill="url(#hatch)" />
          <Body b={d} fill="url(#dots)" />
        </g>
      );
    }
    case 'jupiter':
      return (
        <g>
          {[1.35, 1.6, 1.9].map((k, i) => <motion.ellipse key={k} cx={d.x} cy={d.y} rx={d.r * k} ry={d.r * k * 0.45} fill="none" stroke={SIGNAL} strokeWidth="1" strokeDasharray="6 5" {...draw(i * 0.15)} />)}
          <Body b={d} fill="none" />
          <clipPath id="jup"><circle cx={d.x} cy={d.y} r={d.r} /></clipPath>
          <g clipPath="url(#jup)">
            {[-110, -70, -40, -5, 30, 70, 110].map((y, i) => <rect key={y} x={d.x - d.r} y={d.y + y} width={d.r * 2} height={i % 2 ? 14 : 22} fill={i % 3 === 0 ? 'url(#hatch)' : i % 3 === 1 ? INK : 'url(#dots)'} opacity={i % 3 === 1 ? 0.85 : 0.6} />)}
            <ellipse cx={d.x - 50} cy={d.y + 52} rx="26" ry="14" fill={SIGNAL} stroke={INK} />
          </g>
          <text x={d.x - d.r - 10} y={d.y + d.r * 0.9 + 30} fontFamily="JetBrains Mono Variable" fontSize="10" letterSpacing="2" fill={SIGNAL} textAnchor="end">RADIATION BELT · 4.2 SV/H</text>
          <Body b={o} fill={INK} />
        </g>
      );
    case 'europa':
      return (
        <g>
          <circle cx="1180" cy="20" r="150" fill={PAPER} stroke={INK} strokeWidth="1.5" />
          <clipPath id="jup2"><circle cx="1180" cy="20" r="150" /></clipPath>
          <g clipPath="url(#jup2)">{[-60, -20, 20, 60, 100].map((y, i) => <rect key={y} x="1030" y={20 + y} width="300" height={i % 2 ? 10 : 18} fill={i % 2 ? INK : 'url(#hatch)'} opacity="0.6" />)}</g>
          <Body b={d} fill="url(#hatch-c)" />
          {[['M -60 -20 Q 0 -40 60 -10'], ['M -55 20 Q -10 0 50 30'], ['M -30 -50 Q 10 0 -10 60'], ['M 20 -60 Q 40 0 30 55']].map(([p], i) =>
            <motion.path key={i} d={p} transform={`translate(${d.x} ${d.y})`} fill="none" stroke={SIGNAL} strokeWidth="1.6" {...draw(0.3 + i * 0.12)} />)}
          <rect x={d.x - 6} y={d.y + 14} width="12" height="12" fill="none" stroke={INK} strokeWidth="1.5" />
          <text x={d.x + 10} y={d.y + 24} fontFamily="JetBrains Mono Variable" fontSize="9" fill={INK}>LZ-A</text>
          <Body b={o} fill={INK} label />
        </g>
      );
    case 'helio':
      return (
        <g>
          {Array.from({ length: 16 }, (_, i) => {
            const a = (i / 16) * Math.PI * 2;
            return <line key={i} x1={o.x + Math.cos(a) * (o.r + 6)} y1={o.y + Math.sin(a) * (o.r + 6)} x2={o.x + Math.cos(a) * (o.r + (i % 2 ? 18 : 30))} y2={o.y + Math.sin(a) * (o.r + (i % 2 ? 18 : 30))} stroke={SIGNAL} strokeWidth="2" />;
          })}
          <circle cx={o.x} cy={o.y} r={o.r} fill={SIGNAL} stroke={INK} strokeWidth="1.5" />
          {[880, 1010, 1140].map((x, i) => <motion.path key={x} d={`M ${x} 0 Q ${x - 140} ${H / 2} ${x} ${H}`} fill="none" stroke={i === 2 ? COBALT : INK} strokeWidth={i === 2 ? 2 : 0.8} strokeDasharray={i === 2 ? '12 6' : '3 6'} {...draw(i * 0.2)} />)}
          <text x="905" y="30" fontFamily="JetBrains Mono Variable" fontSize="10" letterSpacing="2" fill={INK}>TERMINATION SHOCK</text>
          <text x="1018" y="450" fontFamily="JetBrains Mono Variable" fontSize="10" letterSpacing="2" fill={COBALT}>HELIOPAUSE</text>
          <text x={o.x - 20} y={o.y + o.r + 48} fontFamily="JetBrains Mono Variable" fontSize="10" letterSpacing="2" fill={INK}>SOL</text>
        </g>
      );
  }
}

function PathTicks({ scene, distanceAu }: { scene: Scene; distanceAu: number }) {
  const [pts, setPts] = useState<{ x: number; y: number; a: number }[]>([]);
  useEffect(() => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', scene.path);
    const len = p.getTotalLength();
    setPts(Array.from({ length: 11 }, (_, i) => {
      const at = (i / 10) * len, a = p.getPointAtLength(at), b = p.getPointAtLength(Math.min(len, at + 1));
      return { x: a.x, y: a.y, a: Math.atan2(b.y - a.y, b.x - a.x) };
    }));
  }, [scene.path]);
  return (
    <g fontFamily="JetBrains Mono Variable" fontSize="9" fill={INK}>
      {pts.map((p, i) => {
        const nx = -Math.sin(p.a), ny = Math.cos(p.a), big = i % 5 === 0;
        return (
          <g key={i}>
            <line x1={p.x - nx * (big ? 9 : 5)} y1={p.y - ny * (big ? 9 : 5)} x2={p.x + nx * (big ? 9 : 5)} y2={p.y + ny * (big ? 9 : 5)} stroke={INK} strokeWidth={big ? 1.4 : 0.8} />
            {big && <text x={p.x + nx * 22} y={p.y + ny * 22 + 3} textAnchor="middle">{((i / 10) * distanceAu).toFixed(distanceAu < 10 ? 1 : 0)}</text>}
          </g>
        );
      })}
    </g>
  );
}

function Ship() {
  return (
    <g strokeLinejoin="miter">
      <polygon points="-16,-9 10,-9 22,0 10,9 -16,9" fill={PAPER} stroke={INK} strokeWidth="1.6" />
      <rect x="-12" y="-9" width="6" height="18" fill={SIGNAL} />
      <polygon points="-16,-9 -8,-9 -14,-19 -20,-19" fill={INK} />
      <polygon points="-16,9 -8,9 -14,19 -20,19" fill={INK} />
      <circle cx="9" cy="0" r="3" fill={COBALT} stroke={INK} strokeWidth="1" />
      <line x1="-4" y1="-5" x2="2" y2="-5" stroke={INK} strokeWidth="1" />
      <line x1="-4" y1="5" x2="2" y2="5" stroke={INK} strokeWidth="1" />
    </g>
  );
}

function Debris() {
  const bits = useMemo(() => {
    const r = rng(Math.floor(Math.random() * 1e9));
    return Array.from({ length: 14 }, () => ({ dx: (r() - 0.5) * 220, dy: (r() - 0.5) * 160, rot: (r() - 0.5) * 900, s: 3 + r() * 7, c: r() }));
  }, []);
  return (
    <g>
      <motion.circle r={6} fill="none" stroke={SIGNAL} strokeWidth="3" initial={{ r: 4, opacity: 1 }} animate={{ r: 70, opacity: 0 }} transition={{ duration: 0.8 }} />
      {bits.map((b, i) => (
        <polygon key={i} className="debris" points={`0,0 ${b.s},${b.s / 3} ${b.s / 2},${b.s}`} fill={b.c > 0.6 ? SIGNAL : b.c > 0.3 ? INK : PAPER} stroke={INK} strokeWidth="0.8"
          style={{ ['--dx' as string]: `${b.dx}px`, ['--dy' as string]: `${b.dy}px`, ['--rot' as string]: `${b.rot}deg` }} />
      ))}
    </g>
  );
}

function Stamp({ x, y, text, sub, color }: { x: number; y: number; text: string; sub: string; color: string }) {
  const w = text.length * 26 + 40;
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="stamp">
        <rect width={w} height="86" rx="4" fill={PAPER} stroke={color} strokeWidth="3" />
        <rect x="7" y="7" width={w - 14} height="72" rx="2" fill="none" stroke={color} strokeWidth="1" strokeDasharray="4 4" />
        <text x={w / 2} y="50" textAnchor="middle" fontFamily="Unbounded Variable" fontWeight="700" fontSize="30" letterSpacing="1" fill={color}>{text}</text>
        <text x={w / 2} y="70" textAnchor="middle" fontFamily="JetBrains Mono Variable" fontSize="11" letterSpacing="3" fill={color}>{sub}</text>
      </g>
    </g>
  );
}
