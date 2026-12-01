// Particle disintegration: rasterise a piece of the page, turn its ink into particles, and blow
// them away in a left-to-right wave on one shared full-screen canvas.

type P = { x: number; y: number; vx: number; vy: number; c: number; delay: number; life: number; age: number; s: number; w: number };

const PALETTE = ['#EEE8F2', '#887694', '#E6B54A', '#A39BAD'];
const RGB = [[238, 232, 242], [136, 118, 148], [230, 181, 74], [163, 155, 173]];
const MAX = 14000;

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let ps: P[] = [];
let raf = 0;
let last = 0;

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function ensure() {
  if (!canvas) {
    canvas = document.createElement('canvas');
    Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: '60' });
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
  }
  const dpr = devicePixelRatio || 1;
  if (canvas.width !== innerWidth * dpr) { canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; }
  ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function nearest(r: number, g: number, b: number) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < RGB.length; i++) {
    const d = (r - RGB[i][0]) ** 2 + (g - RGB[i][1]) ** 2 + (b - RGB[i][2]) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/** Sample an offscreen raster (drawn at CSS px scale) whose top-left sits at page (ox, oy). */
function spawn(src: CanvasRenderingContext2D, w: number, h: number, ox: number, oy: number, speed: number) {
  const data = src.getImageData(0, 0, w, h).data;
  let step = 2;
  // grow the step until the particle budget fits
  const inked = () => { let n = 0; for (let i = 3; i < data.length; i += 4 * 7) if (data[i] > 90) n++; return n * 7; };
  const approx = inked();
  while (approx / (step * step) > MAX && step < 8) step++;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      const a = data[i + 3];
      if (a < 90) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r < 70 && g < 68 && b < 80) continue; // charcoal background
      const wave = x / w;
      ps.push({
        x: ox + x, y: oy + y, vx: 0, vy: 0, c: nearest(r, g, b),
        delay: (wave * 0.55 + Math.random() * 0.18) / speed,
        life: (0.7 + Math.random() * 0.9) / speed, age: 0,
        s: step * (0.7 + Math.random() * 0.5), w: Math.random() * Math.PI * 2,
      });
    }
  }
  if (ps.length > MAX * 1.5) ps.splice(0, ps.length - MAX * 1.5);
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
}

function tick(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  ensure();
  const c = ctx!;
  c.clearRect(0, 0, innerWidth, innerHeight);
  const alive: P[] = [];
  const buckets: P[][] = PALETTE.map(() => []);
  for (const p of ps) {
    p.age += dt;
    if (p.age > p.delay) {
      const t = p.age - p.delay;
      if (t > p.life) continue;
      // wind to the right and up, with a curl so it reads as dust and not a slide
      p.vx += (90 + Math.sin(p.w + t * 6) * 60) * dt;
      p.vy += (-50 + Math.cos(p.w * 1.7 + t * 5) * 70) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    alive.push(p);
    buckets[p.c].push(p);
  }
  ps = alive;
  for (let k = 0; k < PALETTE.length; k++) {
    c.fillStyle = PALETTE[k];
    for (const p of buckets[k]) {
      const t = Math.max(0, p.age - p.delay) / p.life;
      c.globalAlpha = 1 - t * t;
      const s = p.s * (1 - t * 0.7);
      c.fillRect(p.x, p.y, s, s);
    }
  }
  c.globalAlpha = 1;
  if (ps.length) raf = requestAnimationFrame(tick);
  else { raf = 0; c.clearRect(0, 0, innerWidth, innerHeight); }
}

function offscreen(w: number, h: number) {
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w); cv.height = Math.ceil(h);
  return cv.getContext('2d', { willReadFrequently: true })!;
}

/** Disintegrate the visible characters (and their highlight boxes) inside a container. */
export function disintegrateText(container: HTMLElement | null, speed = 1) {
  if (!container || reducedMotion()) return;
  const box = container.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const g = offscreen(box.width, box.height);
  g.textBaseline = 'middle';
  for (const el of container.querySelectorAll<HTMLElement>('.ch')) {
    const r = el.getBoundingClientRect();
    if (r.bottom < box.top || r.top > box.bottom || !el.textContent?.trim() && !el.classList.contains('cursor')) continue;
    const cs = getComputedStyle(el);
    const x = r.left - box.left, y = r.top - box.top;
    if (cs.backgroundColor && !cs.backgroundColor.endsWith(', 0)') && cs.backgroundColor !== 'transparent') {
      g.fillStyle = cs.backgroundColor;
      g.fillRect(x, y, r.width, r.height);
    }
    g.fillStyle = cs.color;
    g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    g.fillText(el.textContent ?? '', x, y + r.height / 2);
  }
  spawn(g, Math.ceil(box.width), Math.ceil(box.height), box.left, box.top, speed);
}

/** Disintegrate an inline SVG. Resolves once the particles exist (so the caller can hide the source). */
export async function disintegrateSvg(svg: SVGSVGElement | null, speed = 1) {
  if (!svg || reducedMotion()) return;
  const box = svg.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('width', String(box.width));
  clone.setAttribute('height', String(box.height));
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const g = offscreen(box.width, box.height);
    g.drawImage(img, 0, 0, box.width, box.height);
    spawn(g, Math.ceil(box.width), Math.ceil(box.height), box.left, box.top, speed);
  } catch { /* rasterising failed: skip the effect, never block the flow */ } finally {
    URL.revokeObjectURL(url);
  }
}
