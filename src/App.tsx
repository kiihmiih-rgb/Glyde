import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { setSound, soundOn } from './sound.ts';
import { music, musicOn } from './music.ts';
import Switch from './components/Switch.tsx';
import FlightDeck from './views/FlightDeck.tsx';
import Board from './views/Board.tsx';
import Intro from './fx/Intro.tsx';

type View = 'deck' | 'board';
const viewFromHash = (): View => (location.hash === '#board' ? 'board' : 'deck');
// intro plays once per browser session; add ?intro to the URL to force it (kiosks / demos)
const wantIntro = () => new URLSearchParams(location.search).has('intro') || !sessionStorage.getItem('glyde.intro');
const TICKER = 'KREO PRESENTS ✦ GLYDE TYPING CONTEST ✦ ONE TRY PER PERSON ✦ TOP THE BOARD ✦ WIN ✦ TYPE FAST ✦ FLY FAR ✦ ';

export default function App() {
  const [intro, setIntro] = useState(wantIntro);
  const endIntro = useCallback(() => { sessionStorage.setItem('glyde.intro', '1'); setIntro(false); }, []);
  const [view, setView] = useState<View>(viewFromHash);
  const [sound, setSoundState] = useState(soundOn);
  const [tunes, setTunes] = useState(musicOn);

  useEffect(() => {
    const h = () => setView(viewFromHash());
    window.addEventListener('hashchange', h);
    // browsers only allow audio after a gesture: the first key or click starts the music (if switched on)
    const unlock = () => music.unlock();
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => { window.removeEventListener('hashchange', h); window.removeEventListener('keydown', unlock); window.removeEventListener('pointerdown', unlock); };
  }, []);

  const go = (v: View) => { location.hash = v === 'board' ? 'board' : ''; setView(v); };

  return (
    <MotionConfig reducedMotion="user">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 keycap-gold px-4 py-2 font-mono text-sm">Skip to game</a>
      <div className="min-h-screen px-5 pb-10 pt-5">
        {/* nameplate */}
        {/* header + ticker stick together, so the ticker is never tucked under anything */}
        <div className="sticky top-3 z-20">
        <header className="device relative z-10 flex h-[76px] items-center gap-4 px-8">
          <div className="plate flex items-center gap-3 px-4 py-2">
            <img src="/brand/kreo-logo-white.png" alt="kreo" translate="no" width={63} height={20} fetchPriority="high" className="h-5 w-auto brightness-0 opacity-80" />
            <span className="h-5 w-px bg-black/25" />
            <span translate="no" className="condensed text-2xl font-bold lowercase leading-none">glyde</span>
          </div>
          <span className="sticker -rotate-6 text-xs">TYPING CONTEST</span>
          <nav className="ml-4 flex gap-3">
            {([['deck', 'Play'], ['board', 'Leaderboard']] as const).map(([v, label]) => (
              <a key={v} href={v === 'board' ? '#board' : '#'} onClick={(e) => { e.preventDefault(); go(v); }} aria-current={view === v ? 'page' : undefined}
                className={`keycap px-5 py-2 font-mono text-sm font-bold tracking-widest ${view === v ? 'text-signal' : ''}`}>{label}</a>
            ))}
          </nav>
          <span className="flex-1" />
          <Switch label="MUSIC" on={tunes} onChange={(v) => { music.set(v); setTunes(v); }} />
          <Switch label="KEY SOUNDS" on={sound} onChange={(v) => { setSound(v); setSoundState(v); }} />
        </header>

        {/* maximalist ticker band */}
        <div aria-hidden="true" className="ticker relative mx-6 mt-3 overflow-hidden rounded-lg bg-signal py-2 shadow-[inset_0_1px_0_rgba(255,255,255,.5),0_4px_0_rgba(60,35,10,.4)]">
          <div className="marquee flex w-max whitespace-nowrap font-mono text-[13px] font-bold leading-5 tracking-[0.25em] text-[#2A1F07]">
            <span>{TICKER.repeat(4)}</span><span>{TICKER.repeat(4)}</span>
          </div>
        </div>
        </div>

        <div id="main" className="relative mt-6 overflow-x-hidden scroll-mt-28">
          <h1 className="sr-only">Kreo Glyde typing contest</h1>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.main key={view} initial={{ x: view === 'board' ? '100%' : '-100%' }} animate={{ x: 0 }} exit={{ x: view === 'board' ? '-100%' : '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
              {view === 'deck' ? <FlightDeck /> : <Board />}
            </motion.main>
          </AnimatePresence>
        </div>
      </div>
      {intro && <Intro onDone={endIntro} />}
    </MotionConfig>
  );
}
