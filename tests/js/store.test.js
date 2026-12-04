import { migrate, levelFor, currentStreak } from '../../js/store.js';

test('migrate fills in missing settings without losing progress', () => {
  const s = migrate({ v: 1, xp: 120, settings: { labels: false, latency: { mic: 50 } } });
  eq(s.xp, 120);
  eq(s.settings.labels, false);
  eq(s.settings.latency, { midi: 10, mic: 50, touch: 30 });
  eq(s.settings.dailyGoalMin, 5);
  eq(s.lessons, {});
});

test('levels', () => {
  eq(levelFor(0), { level: 1, into: 0, span: 100 });
  eq(levelFor(100).level, 2);
  eq(levelFor(299).level, 2);
  eq(levelFor(300).level, 3);
});

test('streak lapses after a missed day', () => {
  const s = { streak: { count: 4, lastDay: '2026-12-02' } };
  eq(currentStreak(s, '2026-12-02'), 4);
  eq(currentStreak(s, '2026-12-03'), 4);
  eq(currentStreak(s, '2026-12-04'), 0);
});
