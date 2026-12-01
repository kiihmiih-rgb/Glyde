// Web Audio synth: mechanical switch clicks, typo thunks, mission cues. No samples shipped.
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
export let soundOn = localStorage.getItem('glyde.sound') !== 'off';
export const setSound = (on: boolean) => { soundOn = on; localStorage.setItem('glyde.sound', on ? 'on' : 'off'); };

function ac() {
  if (!ctx) {
    ctx = new AudioContext();
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  }
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slideTo?: number) {
  const c = ac(), t = c.currentTime + at;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

function click(pitch: number, vol: number) {
  const c = ac(), t = c.currentTime;
  const src = c.createBufferSource(); src.buffer = noise;
  src.playbackRate.value = 0.9 + Math.random() * 0.25;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = pitch; bp.Q.value = 1.4;
  const g = c.createGain(); g.gain.value = vol;
  src.connect(bp).connect(g).connect(c.destination);
  src.start(t);
  tone(150 + Math.random() * 30, 0.025, 'sine', vol * 0.6);
}

export const sfx = {
  key: () => soundOn && click(3200, 0.35),
  space: () => soundOn && click(1700, 0.45),
  typo: () => soundOn && tone(95, 0.09, 'square', 0.07, 0, 70),
  warp: (level: number) => soundOn && tone(300 + level * 120, 0.12, 'triangle', 0.08, 0, 600 + level * 160),
  breach: () => { if (!soundOn) return; tone(220, 0.9, 'sawtooth', 0.09, 0, 40); tone(90, 1.1, 'square', 0.05, 0.05, 30); },
  arrive: () => { if (!soundOn) return; tone(660, 0.14, 'triangle', 0.08); tone(990, 0.3, 'triangle', 0.08, 0.13); },
  transmit: () => { if (!soundOn) return; for (let i = 0; i < 6; i++) tone(1200 + (i % 2) * 600, 0.04, 'square', 0.03, i * 0.06); },
};
