// Strip-chart recorder: thrust (cobalt) and hull (orange) plotted on scrolling graph paper.
export type TapePoint = { t: number; wpm: number; hull: number };

export default function TelemetryTape({ points, height = 64 }: { points: TapePoint[]; height?: number }) {
  const W = 1000, H = height;
  const span = Math.max(30_000, points.at(-1)?.t ?? 0);
  const maxW = Math.max(120, ...points.map((p) => p.wpm));
  const x = (t: number) => (t / span) * W;
  const yW = (w: number) => H - 6 - (w / maxW) * (H - 14);
  const yH = (h: number) => H - 6 - (h / 100) * (H - 14);
  const ticks = [];
  for (let s = 0; s <= span / 1000; s += 5) ticks.push(s);
  return (
    <div className="relative border-t border-line bg-paper/60">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full" style={{ height: H }} aria-label="Telemetry tape">
        {ticks.map((s) => <line key={s} x1={x(s * 1000)} x2={x(s * 1000)} y1={0} y2={H} stroke="#887694" strokeWidth={s % 30 ? 0.5 : 1.2} opacity={0.35} vectorEffect="non-scaling-stroke" />)}
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="#887694" strokeWidth={0.5} opacity={0.3} vectorEffect="non-scaling-stroke" />)}
        {points.length > 1 && <>
          <polyline points={points.map((p) => `${x(p.t)},${yH(p.hull)}`).join(' ')} fill="none" stroke="#E6B54A" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          <polyline points={points.map((p) => `${x(p.t)},${yW(p.wpm)}`).join(' ')} fill="none" stroke="#887694" strokeWidth={2} strokeLinejoin="bevel" vectorEffect="non-scaling-stroke" />
        </>}
      </svg>
      <div className="pointer-events-none absolute left-2 top-1 flex gap-4 font-mono text-[10px] tracking-widest">
        <span className="text-cobalt">━ THRUST (MAX {Math.round(maxW)})</span>
        <span className="text-signal">━ HULL</span>
      </div>
      <div className="pointer-events-none absolute right-2 top-1 font-mono text-[10px] tracking-widest text-ink-2">T+{(span / 1000).toFixed(0)}S SPAN</div>
    </div>
  );
}
