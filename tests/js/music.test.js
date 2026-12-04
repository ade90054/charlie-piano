import { parseNote, diatonic, name, accepts, isBlack } from '../../js/music.js';
import { parseSeq } from '../../js/engine/exercise.js';

test('note names', () => {
  eq([parseNote('C4'), parseNote('A4'), parseNote('F#3'), parseNote('Bb2')], [60, 69, 54, 46]);
  eq([name(60, true), name(61), name(70)], ['C4', 'C♯', 'B♭']);
  eq([isBlack(61), isBlack(64)], [true, false]);
});

test('staff positions', () => {
  eq([diatonic(60), diatonic(64), diatonic(61), diatonic(43)], [28, 30, 28, 18]);
});

test('accepts', () => {
  assert(accepts({ pc: [0] }, 84));
  assert(!accepts({ notes: [60] }, 48));
  assert(accepts({ notes: [60] }, 48, { octaveTolerant: true }));
  assert(!accepts({ notes: [60] }, 36, { octaveTolerant: true }));
});

test('sequence strings', () => {
  eq(parseSeq('E4:1:3 r:2 C4+E4+G4:2'), [
    { midi: 64, beats: 1, finger: '3' },
    { rest: true, beats: 2 },
    { midis: [60, 64, 67], beats: 2, finger: undefined },
  ]);
});
