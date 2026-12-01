import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { Flight } from '../../shared/engine.ts';

const LINE = 68; // px, must match leading below

type WordProps = { target: string; typed: string | undefined; current: boolean; committed: boolean; ok: boolean; idle: boolean };

const Word = memo(function Word({ target, typed, current, committed, ok, idle }: WordProps) {
  const t = typed ?? '';
  const n = Math.max(target.length, t.length);
  const chars = [];
  for (let i = 0; i < n; i++) {
    const want = target[i], got = t[i];
    let cls = 'ch-pending';
    if (i >= target.length) cls = 'ch-extra';
    else if (got !== undefined) cls = got === want ? 'ch-ok' : 'ch-bad';
    else if (committed) cls = 'ch-missed';
    const cursor = current && i === t.length;
    chars.push(<span key={i} className={`ch ${cls} ${cursor ? 'cursor' : ''} ${cursor && idle ? 'cursor-idle' : ''}`}>{i >= target.length ? got : want}</span>);
  }
  const cursorOnSpace = current && t.length >= n;
  return (
    <span data-current={current || undefined} className={`inline-block whitespace-pre ${committed && !ok ? 'w-err' : ''}`}>
      {chars}
      <span className={`ch ${cursorOnSpace ? 'cursor' : ''} ${cursorOnSpace && idle ? 'cursor-idle' : ''}`}> </span>
    </span>
  );
});

export default function Terminal({ flight, version, idle }: { flight: Flight; version: number; idle: boolean }) {
  const inner = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);

  // Keep the active word on the second visible line (Monkeytype-style 3-line window).
  useLayoutEffect(() => {
    const el = inner.current?.querySelector<HTMLElement>('[data-current]');
    if (!el) return; // run finished: hold the last view
    const line = Math.round(el.offsetTop / LINE);
    setShift(Math.max(0, line - 1) * LINE);
  }, [version, flight]);

  return (
    <div className="relative overflow-hidden font-mono text-[44px] tracking-tight" style={{ height: LINE * 3, lineHeight: `${LINE}px` }}>
      <div ref={inner} className="transition-transform duration-150 ease-out" style={{ transform: `translateY(${-shift}px)` }}>
        {flight.words.map((w, i) => (
          <Word key={i} target={w} typed={flight.typed[i]} current={i === flight.idx && !flight.done}
            committed={i < flight.idx} ok={flight.wordOk[i] ?? true} idle={idle} />
        ))}
      </div>
    </div>
  );
}
