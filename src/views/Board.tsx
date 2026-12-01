import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { api, type BoardRow } from '../api.ts';
import FlipText from '../components/FlipText.tsx';
import Patch from '../components/Patch.tsx';

const POLL_MS = 8000;
const TIME_FMT = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

export default function Board() {
  const [data, setData] = useState<{ rows: BoardRow[]; totals: { flights: number; pilots: number } } | null>(null);
  const [stamp, setStamp] = useState(new Date());
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    const load = () => api.board().then((d) => { if (alive) { setData(d); setStamp(new Date()); setErr(''); } }).catch((e) => alive && setErr(e.message));
    load();
    const id = setInterval(load, POLL_MS);
    return () => { alive = false; clearInterval(id); };
  }, []);

  return (
    <div className="device p-8">
      <span className="sticker absolute -left-3 -top-4 z-10 -rotate-6 text-sm">LIVE</span>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-6 px-2">
        <div>
          <div className="label">Kreo × Glyde typing contest · one try per person</div>
          <h2 className="condensed engrave mt-2 text-balance text-[64px] font-bold leading-[0.95]">Leader<span className="text-signal">board</span></h2>
        </div>
        <div className="flex gap-4">
          {[['PLAYERS', data?.totals.pilots ?? 0], ['UPDATED', TIME_FMT.format(stamp)]].map(([k, v]) => (
            <div key={k as string} className="screen px-5 py-3">
              <div className="label">{k}</div>
              <FlipText text={String(v)} className="mt-1 font-mono text-xl font-bold" />
            </div>
          ))}
        </div>
      </header>

      {err && <div className="mb-4 rounded-lg bg-alert px-6 py-2 font-mono text-xs text-paper">{err}</div>}

      <div className="screen overflow-x-auto">
        <table className="w-full min-w-[860px] border-collapse font-mono text-sm">
          <thead>
            <tr className="border-b border-line text-left">
              {['RANK', '', 'NAME', 'SCORE', 'SPEED WPM', 'ACCURACY', 'STATUS'].map((h, i) => (
                <th key={i} className={`label px-4 py-3 font-normal ${i >= 3 && i <= 5 ? 'text-right' : ''}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((r, i) => (
              <motion.tr key={r.id} layout="position" transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }}
                className={`border-b border-line/60 ${i < 3 ? 'text-[16px]' : ''} ${i === 0 ? 'bg-signal/10' : ''}`}>
                <td className="px-4 py-2"><FlipText text={String(i + 1).padStart(2, '0')} className={i < 3 ? 'font-bold text-signal' : 'font-bold'} delay={i * 0.02} /></td>
                <td className="px-2 py-1"><Patch seed={r.patch_seed} size={36} /></td>
                <td className="px-4 py-2" title={r.callsign}><FlipText text={r.callsign.length > 18 ? r.callsign.slice(0, 17).toUpperCase() + '…' : r.callsign.toUpperCase()} delay={i * 0.02} /></td>
                <td className="px-4 py-2 text-right"><FlipText text={String(r.mission_score)} width={6} className="font-bold" delay={i * 0.02} /></td>
                <td className="px-4 py-2 text-right tabular-nums text-cobalt">{r.thrust_wpm.toFixed(1)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{r.accuracy.toFixed(0)}%</td>
                <td className="px-4 py-2">
                  <span className={`rounded-md px-2.5 py-0.5 text-[10px] tracking-widest ${r.status === 'COMPLETED' ? 'border border-cobalt text-ink' : 'bg-alert text-paper'}`}>
                    {r.status === 'COMPLETED' ? 'DONE' : 'BREACH'}
                  </span>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
        {!data && !err && <div className="p-10 font-mono text-sm text-ink-2" aria-live="polite">Loading scores…</div>}
        {data && !data.rows.length && <div className="p-10 font-mono text-sm text-ink-2">No scores yet. Be the first on the board!</div>}
      </div>
    </div>
  );
}
