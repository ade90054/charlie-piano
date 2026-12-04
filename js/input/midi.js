// Web MIDI: connects to every keyboard that is plugged in, including ones
// plugged in later. Chrome on Android supports USB MIDI through an OTG adaptor.
import { input } from './input.js';

let access = null;
const names = new Set();

function onMessage(e) {
  const [status, d1, d2] = e.data;
  const cmd = status & 0xf0;
  if (cmd === 0x90 && d2 > 0) input.note('noteon', d1, { velocity: d2, time: e.timeStamp, source: 'midi' });
  else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) input.note('noteoff', d1, { time: e.timeStamp, source: 'midi' });
}

function refresh() {
  names.clear();
  for (const port of access.inputs.values()) {
    port.onmidimessage = onMessage;
    if (port.state === 'connected') names.add(port.name || 'MIDI keyboard');
  }
  input.setSource('midi', names.size > 0);
}

export function midiSupported() {
  return typeof navigator.requestMIDIAccess === 'function';
}

export async function startMidi() {
  if (access) return true;
  if (!midiSupported()) return false;
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
  } catch {
    return false;
  }
  access.onstatechange = refresh;
  refresh();
  return true;
}

export function midiDevices() {
  return [...names];
}
