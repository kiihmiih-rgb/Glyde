import { motion } from 'motion/react';
import { useId, useMemo } from 'react';

// Deterministic Bauhaus mission patch. Every shape is emitted as a polygon with a FIXED point
// count, so any two patches share path structure and motion can morph one into the other.

const INK = '#EEE8F2', PAPER = '#1C1B20', SIGNAL = '#E6B54A', COBALT = '#887694', SAND = '#34313B';

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function rng(seed: string | number) {
  let a = typeof seed === 'number' ? seed : hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n: number) => n.toFixed(2);
const poly = (pts: [number, number][]) => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';

const N = 48;
/** outline with inradius R: k=0 circle, else regular k-gon (rotated), sampled at N points */
function outline(R: number, k: number, rot: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2 - Math.PI / 2;
    let r = R;
    if (k) {
      const seg = (Math.PI * 2) / k;
      const local = ((((th - rot) % seg) + seg) % seg) - seg / 2;
      r = R / Math.cos(local);
    }
    pts.push([Math.cos(th) * r, Math.sin(th) * r]);
  }
  return poly(pts);
}
const disc = (cx: number, cy: number, r: number, n = 32) =>
  poly(Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * 2 * Math.PI) * r, cy + Math.sin((i / n) * 2 * Math.PI) * r]));
function ellipse(rx: number, ry: number, tilt: number, n = 40) {
  const c = Math.cos(tilt), s = Math.sin(tilt);
  return poly(Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    return [x * c - y * s, x * s + y * c] as [number, number];
  }));
}
function star(cx: number, cy: number, r: number, pointsK: number, inner: number) {
  // always 12 vertices: 6 points; 4-point stars repeat vertices so structure stays fixed
  const pts: [number, number][] = [];
  for (let i = 0; i < 12; i++) {
    const kk = pointsK === 4 ? Math.floor(i * (8 / 12)) : i;
    const a = (kk / (pointsK * 2)) * 2 * Math.PI - Math.PI / 2;
    const rr = kk % 2 ? r * inner : r;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return poly(pts);
}
function bar(i: number, angle: number, w: number, off: number) {
  const c = Math.cos(angle), s = Math.sin(angle), d = off + i * w * 1.9, L = 80;
  const p = (x: number, y: number): [number, number] => [x * c - y * s, x * s + y * c];
  return poly([p(-L, d), p(L, d), p(L, d + w), p(-L, d + w)]);
}

export type PatchGeom = ReturnType<typeof patchGeometry>;
export function patchGeometry(seed: string) {
  const r = rng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const k = pick([0, 0, 5, 6, 8]);
  const rot = k ? Math.PI / k : 0;
  const scheme = pick([
    { field: PAPER, a: COBALT, b: SIGNAL, c: INK },
    { field: COBALT, a: PAPER, b: SIGNAL, c: INK },
    { field: SAND, a: INK, b: SIGNAL, c: COBALT },
    { field: PAPER, a: INK, b: COBALT, c: SIGNAL },
    { field: SIGNAL, a: INK, b: PAPER, c: COBALT },
  ]);
  const planetR = 16 + r() * 22;
  const planetY = 20 + r() * 26;
  const tilt = -0.6 + r() * 1.2;
  return {
    outer: outline(56, k, rot),
    inner: outline(44, k, rot),
    planet: disc(-12 + r() * 24, planetY, planetR),
    orbit: ellipse(30 + r() * 10, 8 + r() * 10, tilt),
    moon: disc(Math.cos(tilt) * 34, Math.sin(tilt) * 34 - 4, 3 + r() * 4, 16),
    star: star(-14 + r() * 28, -18 - r() * 8, 6 + r() * 6, pick([4, 6]), 0.28 + r() * 0.15),
    bars: [0, 1, 2].map((i) => bar(i, -0.9 + r() * 1.8, 2 + r() * 3, -36 + r() * 12)),
    barCount: 1 + Math.floor(r() * 3),
    ...scheme,
  };
}

type Props = { seed: string; callsign?: string; size?: number; label?: string; className?: string };

export default function Patch({ seed, callsign, size = 64, label = 'GLYDE · KREO', className }: Props) {
  const g = useMemo(() => patchGeometry(seed), [seed]);
  const uid = useId().replace(/:/g, '');
  const morph = { type: 'spring', stiffness: 170, damping: 20 } as const;
  const showText = size >= 96 && callsign;
  return (
    <svg viewBox="-70 -70 140 140" width={size} height={size} className={className} role="img" aria-label={`Mission patch ${callsign ?? ''}`}>
      <defs>
        <clipPath id={`c${uid}`}><motion.path initial={false} animate={{ d: g.inner }} transition={morph} /></clipPath>
        <path id={`t${uid}`} d="M -49 0 A 49 49 0 1 1 49 0" />
        <path id={`b${uid}`} d="M -50 0 A 50 50 0 0 0 50 0" />
      </defs>
      <motion.path initial={false} animate={{ d: g.outer, fill: INK }} transition={morph} />
      <motion.path initial={false} animate={{ d: g.inner, fill: g.field }} transition={morph} />
      <g clipPath={`url(#c${uid})`}>
        {g.bars.map((d, i) => (
          <motion.path key={i} initial={false} animate={{ d, fill: g.b, opacity: i < g.barCount ? 1 : 0 }} transition={morph} />
        ))}
        <motion.path initial={false} animate={{ d: g.orbit }} transition={morph} fill="none" stroke={INK} strokeWidth={1.2} strokeDasharray="3 2" />
        <motion.path initial={false} animate={{ d: g.planet, fill: g.a }} transition={morph} stroke={INK} strokeWidth={1.2} />
        <motion.path initial={false} animate={{ d: g.moon, fill: g.c }} transition={morph} />
        <motion.path initial={false} animate={{ d: g.star, fill: g.c }} transition={morph} />
      </g>
      <motion.path initial={false} animate={{ d: g.inner }} transition={morph} fill="none" stroke={INK} strokeWidth={2} />
      {showText && (
        <g fontFamily="'JetBrains Mono Variable', monospace" fontWeight={700} fill={PAPER} fontSize={7} letterSpacing={1.6}>
          <text><textPath href={`#t${uid}`} startOffset="50%" textAnchor="middle">{callsign}</textPath></text>
          <text dy={6}><textPath href={`#b${uid}`} startOffset="50%" textAnchor="middle">{label}</textPath></text>
        </g>
      )}
    </svg>
  );
}
