// Cozy lo-fi background loop, synthesised live with Web Audio (no audio files, nothing to license).
// 72 BPM: soft electric-piano chords, a warm bass, gentle kick + brushed hats, a sparse melody, vinyl crackle.
// Browsers only allow audio after a user gesture: call music.unlock() on the first key/click.

const BPM = 72, BEAT = 60 / BPM, BAR = BEAT * 4;
// Fmaj7 - Em7 - Dm7 - Cmaj7 (+ a Bb lift on the 4th pass), voiced around middle C
const CHORDS = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59], [53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [46, 50, 53, 57]];
const SCALE = [60, 62, 65, 67, 69, 72, 74, 76]; // F major pentatonic-ish melody pool
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

let ctx: AudioContext | null = null, master: GainNode | null = null, bus: BiquadFilterNode | null = null;
let timer = 0, nextBar = 0, barIdx = 0, crackle: AudioBufferSourceNode | null = null, noise: AudioBuffer | null = null;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export let musicOn = localStorage.getItem('glyde.music') !== 'off';

function graph() {
  if (ctx) return ctx;
  ctx = new AudioContext();
  master = ctx.createGain(); master.gain.value = 0;
  bus = ctx.createBiquadFilter(); bus.type = 'lowpass'; bus.frequency.value = 2400; bus.Q.value = 0.4;
  bus.connect(master).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

function epiano(m: number, t: number, dur: number, vol: number) {
  const c = ctx!;
  for (const [type, mul, v] of [['sine', 1, 1], ['triangle', 2, 0.18]] as const) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = hz(m) * mul; o.detune.value = (rnd() - 0.5) * 8;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * v, t + 0.02);
    g.gain.exponentialRampToValueAtTime(vol * v * 0.35, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus!); o.start(t); o.stop(t + dur + 0.05);
  }
}

function bass(m: number, t: number, dur: number) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.value = hz(m - 24);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus!); o.start(t); o.stop(t + dur + 0.05);
}

function kick(t: number) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
  g.gain.setValueAtTime(0.32, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  o.connect(g).connect(master!); o.start(t); o.stop(t + 0.4);
}

function hat(t: number, vol: number) {
  const c = ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noise; f.type = 'highpass'; f.frequency.value = 6500;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  s.connect(f).connect(g).connect(master!); s.start(t, rnd()); s.stop(t + 0.08);
}

function scheduleBar(t: number, i: number) {
  const ch = CHORDS[i % CHORDS.length];
  ch.forEach((m, k) => epiano(m, t + k * 0.012 + (rnd() * 0.01), BAR * 0.95, 0.045));   // slightly strummed
  epiano(ch[1] + 12, t + BEAT * 2.5, BEAT * 1.4, 0.025);                                // off-beat chord stab
  bass(ch[0], t, BEAT * 1.6); bass(ch[0], t + BEAT * 2.5, BEAT * 1.2); bass(ch[2], t + BEAT * 3.5, BEAT * 0.5);
  kick(t); kick(t + BEAT * 2.5);
  for (let b = 0; b < 8; b++) hat(t + b * BEAT / 2 + (b % 2 ? 0.035 : 0), b % 2 ? 0.035 : 0.018); // lazy swing
  for (let b = 0; b < 4; b++) if (rnd() < 0.45) epiano(SCALE[Math.floor(rnd() * SCALE.length)] + 12, t + b * BEAT + (rnd() < 0.5 ? BEAT / 2 : 0), BEAT * 1.5, 0.03);
}

function startCrackle() {
  const c = ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noise; s.loop = true; s.playbackRate.value = 0.5;
  f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8; g.gain.value = 0.012;
  s.connect(f).connect(g).connect(master!); s.start();
  crackle = s;
}

function tick() {
  const c = ctx!;
  // a background tab can stall this timer for minutes: skip ahead instead of firing every missed bar at once
  if (nextBar < c.currentTime) nextBar = c.currentTime + 0.05;
  while (nextBar < c.currentTime + 1.5) { scheduleBar(nextBar, barIdx++); nextBar += BAR; }
}

function play() {
  const c = graph();
  c.resume();
  if (timer) return;
  nextBar = c.currentTime + 0.1; barIdx = 0;
  startCrackle();
  tick(); timer = window.setInterval(tick, 300);
  master!.gain.cancelScheduledValues(c.currentTime);
  master!.gain.setValueAtTime(master!.gain.value, c.currentTime);
  master!.gain.linearRampToValueAtTime(0.55, c.currentTime + 2.5);   // fade in
}

function stop() {
  if (!ctx || !timer) return;
  const c = ctx;
  clearInterval(timer); timer = 0;
  master!.gain.cancelScheduledValues(c.currentTime);
  master!.gain.setValueAtTime(master!.gain.value, c.currentTime);
  master!.gain.linearRampToValueAtTime(0, c.currentTime + 0.8);
  const cr = crackle; crackle = null;
  setTimeout(() => cr?.stop(), 900);
}

export const music = {
  /** call from any user gesture; starts the loop if the switch is on */
  unlock() { if (musicOn) play(); },
  set(on: boolean) { musicOn = on; localStorage.setItem('glyde.music', on ? 'on' : 'off'); on ? play() : stop(); },
};
