// Personal-best ghost: your best completed run on a sector, replayed as progress over time.
// Stored per pilot + sector in this browser (a kiosk keeps one per callsign).
import type { Flight } from '../../shared/engine.ts';

export type Ghost = { score: number; pts: [t: number, progress: number][] };

const key = (callsign: string, missionId: number) => `glyde.ghost.${callsign}.${missionId}`;

export function loadGhost(callsign: string, missionId: number): Ghost | null {
  try { return JSON.parse(localStorage.getItem(key(callsign, missionId)) ?? 'null'); } catch { return null; }
}

/** keep the run if it completed and beat the stored ghost; returns true when it became the new ghost */
export function saveGhost(callsign: string, missionId: number, f: Flight): boolean {
  if (!f.done || f.breached) return false;
  const score = f.score().score, old = loadGhost(callsign, missionId);
  if (old && old.score >= score) return false;
  const pts: [number, number][] = [[0, 0], ...f.samples.map((s) => [Math.round(s.t), +s.progress.toFixed(4)] as [number, number])];
  localStorage.setItem(key(callsign, missionId), JSON.stringify({ score, pts }));
  return true;
}

/** ghost progress (0..1) at ms since start, linear between word commits */
export function ghostAt(g: Ghost, t: number) {
  const p = g.pts;
  if (t <= 0) return 0;
  for (let i = 1; i < p.length; i++) {
    if (t <= p[i][0]) { const [t0, a] = p[i - 1], [t1, b] = p[i]; return a + (b - a) * ((t - t0) / Math.max(1, t1 - t0)); }
  }
  return p.at(-1)![1];
}
