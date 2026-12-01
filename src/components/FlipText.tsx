import { motion } from 'motion/react';

// Split-flap cells: each character is its own flap; changing a char remounts it and it flips in.
export default function FlipText({ text, width, className = '', delay = 0, left = false }: { text: string; width?: number; className?: string; delay?: number; left?: boolean }) {
  const s = !width ? text : left ? text.padEnd(width, ' ').slice(0, width) : text.padStart(width, ' ').slice(-width);
  return (
    <span className={`inline-flex gap-px ${className}`} aria-label={text.trim()} style={{ perspective: 300 }}>
      {[...s].map((ch, i) => (
        <span key={i} aria-hidden className="relative inline-flex h-[1.5em] w-[0.95em] items-center justify-center rounded-[2px] bg-paper-3 leading-none">
          <motion.span key={ch} initial={{ rotateX: -90 }} animate={{ rotateX: 0 }} transition={{ delay: delay + i * 0.025, duration: 0.22, ease: [0.3, 1.6, 0.5, 1] }} style={{ transformOrigin: '50% 0%' }}>
            {ch === ' ' ? ' ' : ch}
          </motion.span>
          <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-paper" />
        </span>
      ))}
    </span>
  );
}
