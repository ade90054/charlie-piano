// Checks every lesson in curriculum.json is well formed.
import { STEPS, parseSeq } from '../../js/engine/exercise.js';
import { parseNote } from '../../js/music.js';

const c = await (await fetch('../content/curriculum.json')).json();

test('curriculum: ids are unique and every step type exists', () => {
  const ids = new Set();
  for (const u of c.units) {
    for (const l of u.lessons) {
      assert(!ids.has(l.id), 'duplicate ' + l.id);
      ids.add(l.id);
      assert(l.steps.length >= 2, l.id + ' is too short');
      for (const s of l.steps) assert(STEPS[s.type], `${l.id}: unknown step ${s.type}`);
    }
  }
});

test('curriculum: notes parse and stay on the on-screen keyboard (C3..C5)', () => {
  const inRange = (m, where) => assert(m >= 48 && m <= 72, `${where}: ${m} is off the keyboard`);
  for (const u of c.units)
    for (const l of u.lessons)
      for (const s of l.steps) {
        const where = `${l.id}/${s.type}`;
        for (const key of ['notes', 'staff'])
          if (typeof s[key] === 'string' && s[key].trim())
            parseSeq(s[key]).forEach((n) => (n.midis || (n.rest ? [] : [n.midi])).forEach((m) => inRange(m, where)));
        for (const key of ['hint', 'mark']) (s[key] || []).forEach((n) => inRange(parseNote(n), where));
        (s.rounds || []).forEach((r) => {
          assert(r.prompt && r.want, where + ': round needs prompt and want');
          (r.hint || []).forEach((n) => inRange(parseNote(n), where));
          (r.want.notes || []).forEach((n) => parseNote(n));
        });
        if (s.type === 'rhythm') assert(Array.isArray(s.pattern) && s.pattern.length, where + ': no pattern');
      }
});
