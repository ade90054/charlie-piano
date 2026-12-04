// Sounds made by the app: a simple piano-like voice for demonstrations and
// the on-screen keyboard, metronome clicks and little reward jingles.
// Whenever the app sounds, the microphone is muted so it doesn't hear it.
import { input } from '../input/input.js';
import { settings } from '../store.js';

let ctx = null;
let master = null;

export function audioContext() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0.7;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
  }
  return ctx;
}

export async function unlockAudio() {
  const c = audioContext();
  if (c.state !== 'running') await c.resume();
}

// How late the speaker plays what the app schedules, in ms. On tablets and
// phones this can be 100-300 ms, so the microphone must stay muted that much
// longer or it hears the tail of the app's own sound as a new note.
export function speakerDelayMs() {
  const c = audioContext();
  return ((c.outputLatency || 0) + (c.baseLatency || 0)) * 1000;
}

// Mutes the microphone while the app's sound plays, plus the speaker delay
// and a little room echo.
function muteWhileSounding(ms) {
  input.muteMic(ms + speakerDelayMs() + 150);
}

const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Additive voice: a few slightly inharmonic partials with a fast attack and a
// pitch-dependent decay, which reads as "piano" to a young ear.
export function playNote(midi, { at = 0, dur = 0.6, vel = 0.8 } = {}) {
  if (!settings().sound) return;
  const c = audioContext();
  const t = Math.max(c.currentTime, at || c.currentTime);
  const f = freq(midi);
  const decay = Math.max(0.6, 2.6 - (midi - 48) * 0.035);
  const out = c.createGain();
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(0.32 * vel, t + 0.006);
  out.gain.exponentialRampToValueAtTime(0.12 * vel, t + 0.25);
  out.gain.exponentialRampToValueAtTime(0.0008, t + Math.max(dur + 0.25, decay));
  const filt = c.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(Math.min(12000, f * 9), t);
  filt.frequency.exponentialRampToValueAtTime(Math.min(8000, f * 3), t + 0.4);
  out.connect(filt).connect(master);
  const partials = [1, 0.5, 0.28, 0.16, 0.08, 0.05];
  const end = t + Math.max(dur + 0.3, decay) + 0.05;
  partials.forEach((a, i) => {
    const n = i + 1;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = f * n * Math.sqrt(1 + 0.0004 * n * n);
    g.gain.value = a;
    o.connect(g).connect(out);
    o.start(t);
    o.stop(end);
  });
  const ms = (t - c.currentTime + Math.max(dur + 0.3, decay)) * 1000;
  muteWhileSounding(ms);
  return end;
}

// Metronome tick: a short burst of filtered noise, like a woodblock. It has no
// pitch, so the microphone's note tracker never takes it for a played note and
// the clicks can keep going while the player plays along. c and dest are for tests.
const noiseBuffers = new WeakMap();
export function click(at = 0, accent = false, c = audioContext(), dest = master) {
  const t = Math.max(c.currentTime, at || c.currentTime);
  if (!noiseBuffers.has(c)) {
    const buf = c.createBuffer(1, Math.round(c.sampleRate * 0.08), c.sampleRate);
    const d = buf.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < d.length; i++) d[i] = (s = (s * 16807) % 2147483647) / 1073741823.5 - 1;
    noiseBuffers.set(c, buf);
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuffers.get(c);
  const band = c.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = accent ? 2600 : 1900;
  band.Q.value = 1.2;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(accent ? 1.6 : 1.1, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  src.connect(band).connect(g).connect(dest);
  src.start(t);
  src.stop(t + 0.08);
}

// Plays a sequence. notes: [{midi, beats}] or [{midis:[..], beats}].
// Calls onNote(index) as each one sounds. Returns a promise for the end.
export function playSequence(notes, { bpm = 90, onNote } = {}) {
  const c = audioContext();
  const spb = 60 / bpm;
  let t = c.currentTime + 0.12;
  const start = t;
  const timers = [];
  notes.forEach((n, i) => {
    const midis = n.midis || (n.midi != null ? [n.midi] : []);
    midis.forEach((m) => playNote(m, { at: t, dur: n.beats * spb * 0.9 }));
    const delay = (t - c.currentTime) * 1000;
    if (onNote) timers.push(setTimeout(() => onNote(i), delay));
    t += n.beats * spb;
  });
  const total = (t - start) * 1000 + 150;
  muteWhileSounding(total + 450);
  let cancel;
  const done = new Promise((resolve) => {
    const end = setTimeout(resolve, total);
    cancel = () => {
      timers.forEach(clearTimeout);
      clearTimeout(end);
      resolve();
    };
  });
  done.cancel = cancel;
  return done;
}

// The little "bip-bip" when a button is tapped: two quick, soft, rising notes
// (C6 then G6). Quiet, so it's cheerful rather than tiring. c and dest are for tests.
export const TAP_VOLUME = 0.09;
export function tapSound(c = audioContext(), dest = master) {
  if (c === ctx && !settings().sound) return;
  const t = c.currentTime + 0.005;
  [[1046.5, 0], [1568, 0.045]].forEach(([f, d]) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f, t + d);
    o.frequency.exponentialRampToValueAtTime(f * 1.03, t + d + 0.05); // a tiny upward lift
    g.gain.setValueAtTime(0.0001, t + d);
    g.gain.exponentialRampToValueAtTime(TAP_VOLUME, t + d + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.11);
    o.connect(g).connect(dest);
    o.start(t + d);
    o.stop(t + d + 0.12);
  });
  if (c === ctx) muteWhileSounding(170);
}

export function chime(good = true) {
  if (!settings().sound) return;
  const c = audioContext();
  const t = c.currentTime + 0.01;
  const notes = good ? [84, 88, 91] : [64, 60];
  notes.forEach((m, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = good ? 'triangle' : 'sine';
    o.frequency.value = freq(m);
    const s = t + i * 0.07;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(good ? 0.18 : 0.12, s + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 0.3);
    o.connect(g).connect(master);
    o.start(s);
    o.stop(s + 0.32);
  });
  muteWhileSounding(450);
}

export function fanfare() {
  if (!settings().sound) return;
  const c = audioContext();
  const t = c.currentTime + 0.05;
  [[72, 0], [76, 0.12], [79, 0.24], [84, 0.36], [79, 0.6], [84, 0.72]].forEach(([m, d]) => {
    playNote(m, { at: t + d, dur: 0.3, vel: 0.6 });
  });
}
