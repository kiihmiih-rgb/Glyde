import { motion } from 'motion/react';

// Mechanical rolling-drum readout. Leading zeros are printed faint, like a real counter.
type Props = { value: number; digits?: number; decimals?: number; className?: string; stiffness?: number };

export default function Odometer({ value, digits = 4, decimals = 0, className = '', stiffness = 260 }: Props) {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  const text = safe.toFixed(decimals).padStart(digits + (decimals ? decimals + 1 : 0), '0');
  const firstSig = text.search(/[1-9]/);
  const intEnd = decimals ? text.indexOf('.') : text.length;
  return (
    <span className={`inline-flex tabular-nums leading-none ${className}`} aria-label={safe.toFixed(decimals)}>
      {[...text].map((ch, i) => {
        const faint = (firstSig === -1 ? i < intEnd - 1 : i < firstSig) && i < intEnd - 1;
        if (ch === '.') return <span key={'dot' + (text.length - i)} aria-hidden>.</span>;
        const d = Number(ch);
        return (
          <span key={text.length - i} aria-hidden className="relative inline-block h-[1em] w-[0.62em] overflow-hidden" style={{ opacity: faint ? 0.22 : 1 }}>
            <motion.span className="absolute left-0 top-0 flex flex-col" initial={false} animate={{ y: `${-d}em` }} transition={{ type: 'spring', stiffness, damping: 26 }}>
              {Array.from({ length: 10 }, (_, n) => <span key={n} className="block h-[1em] text-center">{n}</span>)}
            </motion.span>
          </span>
        );
      })}
    </span>
  );
}
