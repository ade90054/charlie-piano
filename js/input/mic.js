// Microphone input: an AudioWorklet runs the note tracker (pitch.js), and an
// AnalyserNode gives the spectrum used to check chords.
import { input } from './input.js';
import { audioContext } from '../audio/synth.js';
import { matchExpected } from './pitch.js';

let stream = null;
let node = null;
let analyser = null;
let mags = null;

export function micRunning() {
  return !!node;
}

export async function startMic() {
  if (node) return true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
  const ctx = audioContext();
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch {
    return false;
  }
  await ctx.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
  const src = ctx.createMediaStreamSource(stream);
  node = new AudioWorkletNode(ctx, 'charlie-mic', { numberOfInputs: 1, numberOfOutputs: 1 });
  // A silent route to the speakers keeps the browser processing both nodes.
  const silent = ctx.createGain();
  silent.gain.value = 0;
  node.connect(silent).connect(ctx.destination);
  analyser = ctx.createAnalyser();
  analyser.fftSize = 8192;
  analyser.smoothingTimeConstant = 0.3;
  mags = new Float32Array(analyser.frequencyBinCount);
  src.connect(node);
  src.connect(analyser);
  analyser.connect(silent);
  node.port.onmessage = (e) => {
    const ev = e.data;
    if (ev.type === 'level') {
      input.emit('level', ev);
      return;
    }
    const perf = performance.now() - (ctx.currentTime - ev.time) * 1000;
    input.note(ev.type, ev.midi, { velocity: 80, time: perf, source: 'mic' });
  };
  input.setSource('mic', true);
  return true;
}

export function stopMic() {
  if (!node) return;
  node.disconnect();
  stream.getTracks().forEach((t) => t.stop());
  node = analyser = stream = null;
  input.setSource('mic', false);
}

// Are these notes sounding right now? (For chords and two hands.)
export function micHears(expected) {
  if (!analyser) return null;
  analyser.getFloatFrequencyData(mags);
  const lin = mags.map((db) => Math.pow(10, db / 20));
  return matchExpected(lin, audioContext().sampleRate, analyser.fftSize, expected);
}
