import { yin, NoteTracker, midiToFreq, matchExpected } from '../../js/input/pitch.js';

const SR = 48000;

// A piano-like tone: decaying, slightly inharmonic partials, quiet noise.
function pianoTone(midi, seconds, { amp = 0.3, seed = 1 } = {}) {
  const f = midiToFreq(midi);
  const n = Math.round(seconds * SR);
  const out = new Float32Array(n);
  const partials = [1, 0.6, 0.35, 0.2, 0.12, 0.08];
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-t * (1.5 + midi / 40));
    let v = 0;
    partials.forEach((a, k) => {
      const h = k + 1;
      v += a * Math.sin(2 * Math.PI * f * h * Math.sqrt(1 + 0.0003 * h * h) * t);
    });
    out[i] = amp * env * v / 2 + 0.002 * rnd();
  }
  return out;
}

function silence(seconds) {
  return new Float32Array(Math.round(seconds * SR));
}

function concat(parts) {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const out = new Float32Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

function track(samples) {
  const t = new NoteTracker(SR);
  const ev = [];
  for (let i = 0; i < samples.length; i += 128) ev.push(...t.push(samples.subarray(i, i + 128)));
  return ev;
}

test('yin finds the pitch of pure and piano-like tones', () => {
  for (const m of [48, 60, 69, 84]) {
    const buf = pianoTone(m, 0.05).subarray(200, 200 + 2048);
    const r = yin(buf, SR);
    assert(r, 'no pitch for ' + m);
    const got = 69 + 12 * Math.log2(r.freq / 440);
    assert(Math.abs(got - m) < 0.3, `midi ${m} read as ${got.toFixed(2)}`);
  }
});

test('tracker gets single notes right across C2..C7 (>= 98%)', () => {
  let right = 0, total = 0;
  for (let m = 36; m <= 96; m++) {
    const ev = track(concat([silence(0.2), pianoTone(m, 0.6, { seed: m }), silence(0.3)]));
    const on = ev.filter((e) => e.type === 'noteon');
    total++;
    if (on.length === 1 && on[0].midi === m) right++;
    else console.log('miss', m, JSON.stringify(on));
  }
  assert(right / total >= 0.98, `${right}/${total} notes right`);
});

test('tracker separates a melody, including repeated notes', () => {
  const tune = [64, 62, 60, 60, 62, 64];
  const parts = [silence(0.2)];
  tune.forEach((m, i) => parts.push(pianoTone(m, 0.35, { seed: i + 3 })));
  parts.push(silence(0.3));
  const on = track(concat(parts)).filter((e) => e.type === 'noteon');
  eq(on.map((e) => e.midi), tune);
  // Onset times land near the real ones (within 40 ms).
  on.forEach((e, i) => {
    const real = 0.2 + i * 0.35;
    assert(Math.abs(e.time - real) < 0.04, `note ${i} at ${e.time.toFixed(3)}s, expected ${real}`);
  });
});

// A real piano note left to ring: two slightly detuned strings, so the sound
// swells and fades as it dies away, over a long sustain.
function ringingTone(midi, seconds, { amp = 0.3, detune = 1.8, decay = 0.7 } = {}) {
  const f = midiToFreq(midi);
  const out = new Float32Array(Math.round(seconds * SR));
  const partials = [1, 0.6, 0.35, 0.2, 0.12];
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-t * decay);
    let v = 0;
    partials.forEach((a, k) => {
      const h = k + 1;
      v += a * Math.sin(2 * Math.PI * f * h * t) + 0.7 * a * Math.sin(2 * Math.PI * (f + detune) * h * t + k);
    });
    out[i] = (amp * env * v) / 3;
  }
  return out;
}

// The app's "well done" chime (synth.js chime): three quick high notes.
function chimeSound(seconds) {
  const out = new Float32Array(Math.round(seconds * SR));
  [84, 88, 91].forEach((m, k) => {
    const f = midiToFreq(m);
    const start = Math.round(k * 0.07 * SR);
    for (let i = start; i < out.length; i++) {
      const t = (i - start) / SR;
      const tri = (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * f * t));
      out[i] += 0.12 * Math.min(1, t / 0.01) * Math.exp(-t * 15) * tri;
    }
  });
  return out;
}

function mixAt(base, add, at) {
  const o = Math.round(at * SR);
  for (let i = 0; i < add.length && o + i < base.length; i++) base[o + i] += add[i];
  return base;
}

test('a ringing note is not heard again as it dies away, or under the chime', () => {
  // Low C rings for 3 s; the chime plays at 0.5 s (late, as a tablet speaker
  // does); then a high C is played over the dying low note.
  const s = concat([silence(0.2), ringingTone(48, 3, { detune: 8, decay: 0.6 })]);
  mixAt(s, chimeSound(0.5), 0.7);
  mixAt(s, pianoTone(84, 0.6, { amp: 0.25 }), 2.0);
  const on = track(s).filter((e) => e.type === 'noteon').map((e) => e.midi);
  const lowAgain = on.slice(1).filter((m) => m % 12 === 0 && m < 72);
  eq(on[0], 48, 'first note');
  eq(lowAgain, [], `the low note was heard again: ${on}`);
  assert(on.includes(84), `the high C was missed: ${on}`);
});

test('a key struck again while still ringing counts again', () => {
  const s = concat([silence(0.2), ringingTone(55, 2.4, { detune: 8 })]);
  mixAt(s, ringingTone(55, 1.4, { detune: 8 }), 1.2);
  const on = track(s).filter((e) => e.type === 'noteon').map((e) => e.midi);
  eq(on, [55, 55]);
});

test('tracker stays quiet on silence and low noise', () => {
  const noise = new Float32Array(SR);
  let s = 7;
  for (let i = 0; i < noise.length; i++) noise[i] = 0.003 * (((s = (s * 16807) % 2147483647) / 2147483647) - 0.5);
  eq(track(noise).length, 0);
});

test('chord matcher accepts the right triad and rejects a wrong one', () => {
  const size = 8192;
  const mix = new Float32Array(size);
  [60, 64, 67].forEach((m, k) => {
    const t = pianoTone(m, 0.3, { seed: k + 11 });
    for (let i = 0; i < size; i++) mix[i] += t[2000 + i];
  });
  // Magnitude spectrum by a plain DFT of the bins we need (fine for a test).
  const mags = new Float32Array(size / 2);
  for (let b = 1; b < 600; b++) {
    let re = 0, im = 0;
    for (let i = 0; i < size; i++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
      const a = (2 * Math.PI * b * i) / size;
      re += mix[i] * w * Math.cos(a);
      im -= mix[i] * w * Math.sin(a);
    }
    mags[b] = Math.hypot(re, im);
  }
  assert(matchExpected(mags, SR, size, [60, 64, 67]).all, 'C major not heard');
  assert(!matchExpected(mags, SR, size, [60, 63, 67]).all, 'C minor wrongly heard');
  assert(!matchExpected(mags, SR, size, [62, 65, 69]).all, 'D minor wrongly heard');
});

// The metronome's clicks, rendered by the real synth code.
async function renderClicks(seconds, times) {
  const { click } = await import('../../js/audio/synth.js');
  const oc = new OfflineAudioContext(1, Math.round(seconds * SR), SR);
  times.forEach((t, k) => click(t, k % 4 === 0, oc, oc.destination));
  return (await oc.startRendering()).getChannelData(0);
}

test('metronome clicks are never heard as notes', async () => {
  const beats = [...Array(12).keys()].map((k) => 0.2 + k * 0.5);
  const s = await renderClicks(6.5, beats);
  eq(track(s).filter((e) => e.type === 'noteon').length, 0);
});

test('notes played along with the clicks are all heard', async () => {
  // Each note lands a little off its click, as a child's playing does.
  const beats = [...Array(8).keys()].map((k) => 0.3 + k * 0.6);
  const offs = [0, 0.03, -0.03, 0.06, -0.05, 0.01, 0.04, -0.02];
  const tune = [60, 62, 64, 65, 67, 65, 64, 62];
  const s = await renderClicks(5.6, beats);
  beats.forEach((b, i) => mixAt(s, pianoTone(tune[i], 0.55, { amp: 0.25, seed: i + 20 }), b + offs[i]));
  const on = track(s).filter((e) => e.type === 'noteon');
  eq(on.map((e) => e.midi), tune);
  on.forEach((e, i) => {
    const real = beats[i] + offs[i];
    assert(Math.abs(e.time - real) < 0.06, `note ${i} at ${e.time.toFixed(3)}s, played at ${real.toFixed(3)}`);
  });
});

// Speech-like sound: vowels whose pitch glides as a speaking voice does, with
// natural wobble and soft starts, in a man's, a woman's and a child's range.
const VOWELS = [[730, 1090, 2440], [530, 1840, 2480], [270, 2290, 3010], [570, 840, 2410], [300, 870, 2240]];
function speech(base, syllables, seed) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const parts = [];
  for (let k = 0; k < syllables; k++) {
    const fa = base * (1.15 - (0.3 * k) / syllables) * (0.9 + rnd() * 0.2);
    const fb = fa * (0.8 + rnd() * 0.45);
    const secs = 0.12 + rnd() * 0.25, F = VOWELS[Math.floor(rnd() * 5)];
    const ramp = 0.03 + rnd() * 0.05, vib = 4 + rnd() * 3;
    const out = new Float32Array(Math.round(secs * SR));
    let ph = 0, jit = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / SR, x = t / secs;
      jit = jit * 0.999 + (rnd() - 0.5) * 0.0016;
      const f0 = (fa + (fb - fa) * x * x * (3 - 2 * x)) * (1 + 0.012 * Math.sin(2 * Math.PI * vib * t) + jit);
      ph += f0 / SR;
      let v = 0;
      for (let h = 1; h * f0 < 4000; h++) {
        let g = 0;
        for (const Fk of F) { const B = 90 + Fk * 0.06; g += 1 / Math.sqrt((1 - (h * f0 / Fk) ** 2) ** 2 + ((h * f0 * B) / (Fk * Fk)) ** 2); }
        v += (Math.sin(2 * Math.PI * h * ph) * g) / h ** 1.2;
      }
      const env = Math.min(1, t / ramp) * Math.min(1, (secs - t) / 0.05);
      out[i] = (0.25 * env * v) / 12 + 0.01 * env * (rnd() - 0.5);
    }
    parts.push(out, silence(0.04 + rnd() * 0.12));
  }
  return concat(parts);
}

test('people talking are not heard as notes', () => {
  let heard = 0;
  for (const [base, seed] of [[115, 3], [205, 5], [280, 7]]) {
    heard += track(speech(base, 12, seed)).filter((e) => e.type === 'noteon').length;
  }
  assert(heard <= 2, `${heard} notes heard in 36 spoken syllables`);
});

test('the button tap sound is short, soft and never heard as a note', async () => {
  const { tapSound, TAP_VOLUME } = await import('../../js/audio/synth.js');
  const oc = new OfflineAudioContext(1, Math.round(0.6 * SR), SR);
  tapSound(oc, oc.destination);
  const s = (await oc.startRendering()).getChannelData(0);
  let peak = 0, last = 0;
  s.forEach((v, i) => { if (Math.abs(v) > peak) peak = Math.abs(v); if (Math.abs(v) > 0.002) last = i; });
  assert(peak > 0.02 && peak <= TAP_VOLUME * 1.6, `peak ${peak.toFixed(3)}`);
  assert(last / SR < 0.15, `still sounding at ${(last / SR).toFixed(2)} s`);
  // Too short for the tracker's steadiness check, so it can't become a note.
  const padded = concat([silence(0.2), s]);
  eq(track(padded).filter((e) => e.type === 'noteon').length, 0);
});
