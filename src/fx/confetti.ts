// Confetti burst for a new personal best or a #1 placing. One shared canvas, stops when empty.
import { reducedMotion } from './dust.ts';

type C = { x: number; y: number; vx: number; vy: number; r: number; vr: number; w: number; h: number; c: string; life: number };
const COLORS = ['#E6B54A', '#F2CD78', '#887694', '#9B4CE2', '#EEE8F2'];
let cv: HTMLCanvasElement | null = null, ctx: CanvasRenderingContext2D | null = null, ps: C[] = [], raf = 0, last = 0;

export function confetti(x = innerWidth / 2, y = innerHeight * 0.35, n = 160) {
  if (reducedMotion()) return;
  if (!cv) {
    cv = document.createElement('canvas');
    Object.assign(cv.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: '70' });
    document.body.appendChild(cv);
    ctx = cv.getContext('2d');
  }
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, s = 380 + Math.random() * 620;
    ps.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14,
      w: 6 + Math.random() * 8, h: 3 + Math.random() * 5, c: COLORS[i % COLORS.length], life: 1.6 + Math.random() * 1.2 });
  }
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
}

function tick(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const dpr = devicePixelRatio || 1;
  if (cv!.width !== innerWidth * dpr) { cv!.width = innerWidth * dpr; cv!.height = innerHeight * dpr; }
  const c = ctx!; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight);
  ps = ps.filter((p) => (p.life -= dt) > 0 && p.y < innerHeight + 40);
  for (const p of ps) {
    p.vy += 900 * dt; p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 0.6 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.globalAlpha = Math.min(1, p.life * 2);
    c.fillStyle = p.c; c.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.r * 2)), p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 0.5);
    c.restore();
  }
  if (ps.length) raf = requestAnimationFrame(tick); else { raf = 0; c.clearRect(0, 0, innerWidth, innerHeight); }
}
