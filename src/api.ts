import type { FlightEvent, ScoreParts } from '../shared/engine.ts';

export type Passage = { id: number; code: string; text: string; scene: string; distance_au: number };
export type BoardRow = {
  id: number; mission_score: number; thrust_wpm: number; accuracy: number; hull_integrity: number; max_warp_streak: number;
  status: 'COMPLETED' | 'HULL_BREACH'; completed_at: string; callsign: string; patch_seed: string; sector_code: string; title: string;
};
export type EntryResult = { id: number; score: number; parts: ScoreParts; wpm: number; accuracy: number; rank: number; total: number };
export type Contact = { name: string; phone: string; email: string; consent: boolean };

/** error carrying the server's JSON body (e.g. the existing rank on "already played") */
export class ApiError extends Error {
  status: number; data: Record<string, unknown>;
  constructor(status: number, data: Record<string, unknown>) { super(String(data.error ?? `Network error ${status}`)); this.status = status; this.data = data; }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: `Network error ${res.status}` }));
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export const api = {
  start: (c: Contact) => call<{ passage: Passage; ticket: string }>('/api/start', c),
  submit: (b: { ticket: string; events: FlightEvent[] }) => call<EntryResult>('/api/entries', b),
  board: () => call<{ rows: BoardRow[]; totals: { flights: number; pilots: number } }>('/api/leaderboard'),
};
