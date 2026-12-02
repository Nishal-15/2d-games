/**
 * audio.js — sound effects synthesized with the Web Audio API (no audio files).
 *
 * Browsers only allow audio after a user gesture, so the AudioContext is created
 * (or resumed) on the first key press / click. Until then — and in environments
 * without Web Audio — playSound() quietly does nothing.
 *
 * Mute state is remembered per browser (localStorage, wrapped in try/catch).
 */
const MUTE_KEY = 'space-farmer.muted';
const MASTER_VOLUME = 0.35;

let audioContext = null;
let master = null;
let muted = loadMuted();

// ---------- Setup ----------
/** Unlock audio on the first user gesture. Call once at startup. */
export function initAudio() {
  const unlock = () => {
    ensureContext();
    if (audioContext?.state === 'suspended') audioContext.resume();
  };
  window.addEventListener('keydown', unlock);
  window.addEventListener('pointerdown', unlock);
}

function ensureContext() {
  if (audioContext) return audioContext;
  const AudioCtor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AudioCtor) return null;
  audioContext = new AudioCtor();
  master = audioContext.createGain();
  master.gain.value = muted ? 0 : MASTER_VOLUME;
  master.connect(audioContext.destination);
  return audioContext;
}

// ---------- Mute ----------
export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, audioContext.currentTime, 0.02);
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Storage blocked (private mode etc.): mute still works for this session.
  }
  return muted;
}

function loadMuted() {
  try {
    return globalThis.localStorage?.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

// ---------- Sound recipes ----------
// Each recipe schedules oscillators / noise on the shared context at time `t`.
const SOUNDS = {
  /** Gurgling pour: filtered noise wash plus falling bubble blips. */
  pour: (t) => {
    noise(t, 0.35, { filter: 900, q: 1.5, volume: 0.25 });
    [0, 0.07, 0.15, 0.22].forEach((offset, i) => tone(t + offset, 0.07, { from: 700 - i * 60, to: 380, type: 'sine', volume: 0.25 }));
  },
  /** Canister starts filling: low rising swirl. */
  fill: (t) => tone(t, 0.25, { from: 220, to: 440, type: 'triangle', volume: 0.25 }),
  /** Pickup / catch / canister full: bright two-note blip. */
  pickup: (t) => {
    tone(t, 0.07, { from: 880, type: 'square', volume: 0.12 });
    tone(t + 0.07, 0.12, { from: 1320, type: 'square', volume: 0.12 });
  },
  /** Growth stage reached: soft bell. */
  grow: (t) => bell(t, 988, 0.6),
  /** Plant matured: bright three-note chime. */
  mature: (t) => [1047, 1319, 1568].forEach((f, i) => bell(t + i * 0.09, f, 0.8)),
  /** Hazard warning: two short beeps. */
  warning: (t) => {
    tone(t, 0.09, { from: 660, type: 'square', volume: 0.14 });
    tone(t + 0.14, 0.09, { from: 660, type: 'square', volume: 0.14 });
  },
  /** Last-seconds timer tick. */
  tick: (t) => tone(t, 0.04, { from: 1200, type: 'square', volume: 0.08 }),
  /** Debris hits a plant: low thud. */
  hit: (t) => {
    noise(t, 0.18, { filter: 300, q: 0.7, volume: 0.5 });
    tone(t, 0.2, { from: 140, to: 60, type: 'sine', volume: 0.4 });
  },
  /** A plant dies: slow falling tone. */
  wilt: (t) => tone(t, 0.6, { from: 330, to: 110, type: 'sawtooth', volume: 0.1, filter: 900 }),
  /** Wall lever clack. */
  switch: (t) => {
    noise(t, 0.05, { filter: 2500, q: 2, volume: 0.3 });
    tone(t, 0.06, { from: 300, type: 'square', volume: 0.08 });
  },
  /** UI button. */
  click: (t) => tone(t, 0.04, { from: 1000, to: 700, type: 'triangle', volume: 0.15 }),
  /** Level cleared: rising major arpeggio. */
  win: (t) => [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.12, 0.28, { from: f, type: 'triangle', volume: 0.22 })),
  /** Level failed: falling minor phrase. */
  lose: (t) => [392, 311, 262, 196].forEach((f, i) => tone(t + i * 0.16, 0.32, { from: f, type: 'triangle', volume: 0.22 })),
};

export const SOUND_NAMES = Object.freeze(Object.keys(SOUNDS));

/** Play a named effect. Safe to call any time: no-op while muted or before audio unlocks. */
export function playSound(name) {
  if (muted || !audioContext || audioContext.state !== 'running') return false;
  const recipe = SOUNDS[name];
  if (!recipe) throw new Error(`[audio] Unknown sound "${name}"`);
  recipe(audioContext.currentTime + 0.005);
  return true;
}

// ---------- Building blocks ----------
/** Oscillator with a quick attack, exponential release and optional pitch glide. */
function tone(t, duration, { from, to = from, type = 'sine', volume = 0.2, filter = null }) {
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + duration);

  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

  let node = osc;
  if (filter) {
    const lowpass = audioContext.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = filter;
    osc.connect(lowpass);
    node = lowpass;
  }
  node.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

/** Sine with a long ring-out and a quiet overtone. */
function bell(t, frequency, duration) {
  tone(t, duration, { from: frequency, type: 'sine', volume: 0.22 });
  tone(t, duration * 0.6, { from: frequency * 2.01, type: 'sine', volume: 0.06 });
}

let noiseBuffer = null;
/** Short burst of band-passed white noise (splashes, thuds, clacks). */
function noise(t, duration, { filter = 1000, q = 1, volume = 0.3 }) {
  if (!noiseBuffer) {
    const length = audioContext.sampleRate;
    noiseBuffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = audioContext.createBufferSource();
  source.buffer = noiseBuffer;
  const band = audioContext.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = filter;
  band.Q.value = q;
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  source.connect(band);
  band.connect(gain);
  gain.connect(master);
  source.start(t);
  source.stop(t + duration + 0.02);
}
