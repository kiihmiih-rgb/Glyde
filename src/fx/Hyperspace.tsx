import { useEffect, useRef } from 'react';
import { reducedMotion } from './dust.ts';

// Hyperspace tunnel drawn like a plotter: ink star streaks plus a cobalt wireframe tunnel,
// converging on a vanishing point given in the chart's 1200x460 viewBox space.
// intensity 0 = off, ~0.3 = hyperdrive streaks, 1 = full jump (tunnel + paper whiteout).

const VB_W = 1200, VB_H = 460;
type Star = { x: number; y: number; z: number; c: number };
const COLORS = ['238,232,242', '238,232,242', '238,232,242', '136,118,148', '230,181,74'];

export default function Hyperspace({ intensity, vx, vy, rate = 1 }: { intensity: number; vx: number; vy: number; rate?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const target = useRef(intensity);
  const vp = useRef({ vx, vy });
  const rateRef = useRef(rate);
  rateRef.current = rate;
  target.current = intensity;
  vp.current = { vx, vy };

  useEffect(() => {
    if (reducedMotion()) return;
    const cv = ref.current!, ctx = cv.getContext('2d')!;
    const stars: Star[] = Array.from({ length: 420 }, () => fresh(Math.random()));
    let cur = 0, raf = 0, last = performance.now(), spin = 0, ringPhase = 0, cleared = true;

    function fresh(z = 1): Star {
      const a = Math.random() * Math.PI * 2, r = 0.05 + Math.random() * 1.4;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r, z, c: Math.floor(Math.random() * COLORS.length) };
    }

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      cur += (target.current - cur) * Math.min(1, dt * rateRef.current * (target.current > cur ? 2.2 : 3.5));
      const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (cur < 0.01) {
        if (!cleared) { ctx.clearRect(0, 0, w, h); cleared = true; }
        raf = requestAnimationFrame(loop);
        return;
      }
      cleared = false;
      ctx.clearRect(0, 0, w, h);
      // map viewBox point -> canvas (chart uses preserveAspectRatio slice)
      const k = Math.max(w / VB_W, h / VB_H);
      const cx = (w - VB_W * k) / 2 + vp.current.vx * k, cy = (h - VB_H * k) / 2 + vp.current.vy * k;
      const f = Math.max(w, h) * 0.55;
      const speed = 0.15 + cur * cur * 2.6;
      spin += dt * cur * 0.6;

      // paper whiteout at full jump: the chart dissolves into the tunnel
      if (cur > 0.55) {
        ctx.fillStyle = `rgba(28,27,32,${Math.min(0.92, (cur - 0.55) * 2.2)})`;
        ctx.fillRect(0, 0, w, h);
      }

      // wireframe tunnel rings
      if (cur > 0.4) {
        ringPhase = (ringPhase + dt * speed * 1.4) % 1;
        const a = (cur - 0.4) / 0.6;
        for (let i = 0; i < 14; i++) {
          const z = 1 - ((i / 14 + ringPhase) % 1);
          if (z < 0.04) continue;
          const r = (0.9 / z) * f * 0.35;
          ctx.strokeStyle = `rgba(136,118,148,${a * 0.55 * (1 - z)})`;
          ctx.lineWidth = 1 + (1 - z) * 1.5;
          ctx.setLineDash(i % 3 === 0 ? [] : [6, 6]);
          ctx.beginPath();
          // octagonal section, rotating: reads as an engineered tunnel, not a glow
          for (let s = 0; s <= 8; s++) {
            const th = spin + (s / 8) * Math.PI * 2;
            const px = cx + Math.cos(th) * r, py = cy + Math.sin(th) * r;
            s ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
        // longitudinal rails
        ctx.strokeStyle = `rgba(238,232,242,${a * 0.25})`;
        ctx.lineWidth = 1;
        for (let s = 0; s < 8; s++) {
          const th = spin + (s / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(th) * f * 0.02, cy + Math.sin(th) * f * 0.02);
          ctx.lineTo(cx + Math.cos(th) * f * 3, cy + Math.sin(th) * f * 3);
          ctx.stroke();
        }
      }

      // star streaks
      ctx.lineCap = 'butt';
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const prevZ = s.z;
        s.z -= speed * dt;
        if (s.z <= 0.02) { stars[i] = fresh(); continue; }
        const tail = Math.min(1, prevZ + speed * 0.09 * cur);
        const x1 = cx + (s.x / s.z) * f, y1 = cy + (s.y / s.z) * f;
        const x0 = cx + (s.x / tail) * f, y0 = cy + (s.y / tail) * f;
        if (x1 < -50 || x1 > w + 50 || y1 < -50 || y1 > h + 50) { stars[i] = fresh(); continue; }
        ctx.strokeStyle = `rgba(${COLORS[s.c]},${Math.min(1, cur * 1.4) * (1 - s.z) ** 0.7})`;
        ctx.lineWidth = 0.6 + (1 - s.z) * 2.4 * cur;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }

      // jump core: a hard orange target ring at the vanishing point
      if (cur > 0.75) {
        const a = (cur - 0.75) / 0.25;
        ctx.strokeStyle = `rgba(230,181,74,${a})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, 10 + a * 18, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = `rgba(238,232,242,${a})`;
        ctx.fillRect(cx - 3, cy - 3, 6, 6);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
