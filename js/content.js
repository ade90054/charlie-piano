// Loads the curriculum and works out what's unlocked.
import { get } from './store.js';

let curriculum = null;

export async function loadCurriculum() {
  if (!curriculum) {
    const r = await fetch(new URL('../content/curriculum.json', import.meta.url));
    curriculum = await r.json();
  }
  return curriculum;
}

export function allLessons(c = curriculum) {
  return c.units.flatMap((u) => u.lessons.map((l) => ({ ...l, unit: u })));
}

export function findLesson(id, c = curriculum) {
  return allLessons(c).find((l) => l.id === id);
}

// A lesson unlocks when the one before it has at least one star.
export function lessonState(id, c = curriculum, s = get()) {
  const list = allLessons(c);
  const i = list.findIndex((l) => l.id === id);
  if (i < 0) return 'locked';
  const done = (s.lessons[id]?.stars || 0) > 0;
  if (done) return 'done';
  if (i === 0 || s.settings.unlockAll || (s.lessons[list[i - 1].id]?.stars || 0) > 0) return 'open';
  return 'locked';
}

export function nextLesson(c = curriculum, s = get()) {
  return allLessons(c).find((l) => lessonState(l.id, c, s) === 'open') || null;
}

export function unitDone(unit, s = get()) {
  return unit.lessons.length > 0 && unit.lessons.every((l) => (s.lessons[l.id]?.stars || 0) > 0);
}
