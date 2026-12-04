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
