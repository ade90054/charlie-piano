// Small music-theory helpers.

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const PC_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
// For each pitch class: the letter index and accidental, spelling black keys as sharps.
const SPELL = [
  [0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [5, 1], [6, 0],
];

export const isBlack = (m) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
export const pc = (m) => ((m % 12) + 12) % 12;
export const octave = (m) => Math.floor(m / 12) - 1;

export function name(m, withOctave = false) {
  return PC_NAMES[pc(m)] + (withOctave ? octave(m) : '');
}

export function letter(m) {
  return LETTERS[SPELL[pc(m)][0]];
}

// Diatonic step number (C4 = 28): the staff position.
export function diatonic(m) {
  return (octave(m)) * 7 + SPELL[pc(m)][0];
}

export function accidental(m) {
  return SPELL[pc(m)][1] ? 'sharp' : null;
}

// One colour per letter, used on keys and noteheads so beginners can match them.
export const LETTER_COLOURS = {
  C: '#e63946', D: '#f3722c', E: '#e9a400', F: '#43aa8b', G: '#277da1', A: '#5a4fcf', B: '#b5179e',
};

export function colourOf(m) {
  return isBlack(m) ? '#555' : LETTER_COLOURS[letter(m)];
}

// Note names like "C4", "F#3", "Bb4" to MIDI.
export function parseNote(s) {
  const mm = /^([A-Ga-g])([#b♯♭]?)(-?\d)$/.exec(s.trim());
  if (!mm) throw new Error('Bad note ' + s);
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[mm[1].toUpperCase()];
  const acc = mm[2] === '#' || mm[2] === '♯' ? 1 : mm[2] === 'b' || mm[2] === '♭' ? -1 : 0;
  return (Number(mm[3]) + 1) * 12 + base + acc;
}

// Beats to a note value code used by the staff renderer.
export function durCode(beats) {
  return { 0.5: '8', 1: 'q', 1.5: 'qd', 2: 'h', 3: 'hd', 4: 'w' }[beats] || 'q';
}

// Does a played note satisfy what was asked?
// want: {notes:[midi]} exact | {pc:[n]} any octave | {range:[lo,hi]} | {any:true}
export function accepts(want, midi, { octaveTolerant = false } = {}) {
  if (want.any) return true;
  if (want.range) return midi >= want.range[0] && midi <= want.range[1];
  if (want.pc) return want.pc.includes(pc(midi));
  if (want.notes) {
    if (want.notes.includes(midi)) return true;
    if (octaveTolerant) return want.notes.some((n) => pc(n) === pc(midi) && Math.abs(n - midi) === 12);
  }
  return false;
}
