import { WaitJudge, judgeTiming, starsFor, onsets } from '../../js/engine/judge.js';

test('wait judge: right notes advance, wrong ones cost credit', () => {
  const j = new WaitJudge([{ notes: [64] }, { notes: [62] }, { notes: [60] }]);
  eq(j.play(64), 'ok');
  eq(j.play(65), 'bad');
  eq(j.play(62), 'ok');
  eq(j.play(60), 'ok');
  assert(j.done);
  eq(j.play(60), 'done');
  eq(Math.round(j.score() * 100), 83); // (1 + 0.5 + 1) / 3
});

test('wait judge: pitch class and range targets', () => {
  const j = new WaitJudge([{ pc: [0] }, { range: [21, 59] }, { any: true }]);
  eq(j.play(72), 'ok');
  eq(j.play(60), 'bad');
  eq(j.play(48), 'ok');
  eq(j.play(99), 'ok');
});

test('wait judge: microphone forgives octave errors only when asked', () => {
  eq(new WaitJudge([{ notes: [60] }]).play(72), 'bad');
  eq(new WaitJudge([{ notes: [60] }], { octaveTolerant: true }).play(72), 'ok');
});

test('wait judge: chords need all notes together', () => {
  const j = new WaitJudge([{ chord: [60, 64, 67] }]);
  eq(j.play(60, 0), 'part');
  eq(j.play(64, 50), 'part');
  eq(j.play(67, 100), 'ok');
  const slow = new WaitJudge([{ chord: [60, 64, 67] }]);
  slow.play(60, 0);
  slow.play(64, 100);
  eq(slow.play(67, 2000), 'part'); // the first notes are too old
});

test('wait judge: black-key sets may be played one by one', () => {
  const j = new WaitJudge([{ pcset: [6, 8, 10] }]);
  eq(j.play(54, 0), 'part');
  eq(j.play(56, 3000), 'part');
  eq(j.play(70, 6000), 'ok'); // any octave
});

test('timing: perfect, good, missed and extra taps', () => {
  const r = judgeTiming([0, 1000, 2000, 3000], [20, 1150, 5000]);
  eq(r.results.map((x) => x.kind), ['perfect', 'good', 'miss', 'miss']);
  eq(r.extras, 1);
  assert(r.score > 0.3 && r.score < 0.5, 'score ' + r.score);
  eq(judgeTiming([0, 500], [0, 500]).score, 1);
});

test('stars and onsets', () => {
  eq([starsFor(1), starsFor(0.7), starsFor(0.2)], [3, 2, 1]);
  eq(onsets([1, 1, 2, { beats: 1, rest: true }, 1]), { onsets: [0, 1, 2, 5], total: 6 });
});
