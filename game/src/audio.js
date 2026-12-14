// Synthesised sound: every effect is a few oscillators and a noise puff,
// so the game ships no audio files and makes no network request. The
// context starts on the first click or key press, as browsers require.

let ctx = null;
let muted = false;

export function unlockAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.08, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1400;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move: () => { noise(0.12, 0.03); tone(240, 0.1, 'sine', 0.04, 320); },
  swing: () => noise(0.14, 0.07),
  shoot: () => tone(980, 0.16, 'sawtooth', 0.05, 320),
  hit: () => { tone(160, 0.16, 'square', 0.1, 70); noise(0.1, 0.06); },
  crit: () => { tone(1320, 0.2, 'square', 0.08, 520); tone(880, 0.24, 'triangle', 0.09, null, 0.05); },
  miss: () => tone(520, 0.18, 'sine', 0.06, 240),
  heal: () => { tone(523, 0.16, 'sine', 0.07); tone(784, 0.22, 'sine', 0.07, null, 0.1); },
  shield: () => tone(392, 0.2, 'triangle', 0.08, 587),
  wave: () => { noise(0.55, 0.13); tone(110, 0.55, 'sine', 0.11, 55); },
  death: () => tone(300, 0.4, 'triangle', 0.09, 60),
  turn: () => tone(440, 0.09, 'triangle', 0.05, 554),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.09, null, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.09, null, i * 0.16)),
};
