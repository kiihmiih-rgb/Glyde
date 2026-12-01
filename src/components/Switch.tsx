import { motion } from 'motion/react';

// Physical toggle: a sunk track, a metal knob that slides, a gold LED that lights when on.
export default function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="group flex items-center gap-2.5">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${on ? 'bg-signal shadow-[0_0_8px_2px_rgba(230,181,74,.7)]' : 'bg-[#3a3440]'}`} />
      <span className="relative h-7 w-[52px] rounded-full bg-[#100E13] shadow-[inset_0_3px_6px_rgba(0,0,0,.9),0_1px_0_rgba(255,255,255,.12)]">
        <motion.span className="absolute top-[3px] h-[22px] w-[22px] rounded-full"
          style={{ background: 'radial-gradient(circle at 35% 30%, #F4EEF7, #A79DB0 60%, #6F6678)', boxShadow: '0 2px 4px rgba(0,0,0,.6), inset 0 -1px 1px rgba(0,0,0,.3)' }}
          initial={false} animate={{ left: on ? 27 : 3 }} transition={{ type: 'spring', stiffness: 700, damping: 30 }} />
      </span>
      <span className="engrave font-mono text-[11px] font-bold tracking-[0.18em] text-ink-2 transition-colors group-hover:text-ink">{label}</span>
    </button>
  );
}
