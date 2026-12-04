// Progress and settings, kept on the device in localStorage.
// Grown-ups can export it as a backup file, because clearing the browser's
// data would otherwise wipe it.

const KEY = 'charlie.v1';

function fresh() {
  return {
    v: 1,
    xp: 0,
    lessons: {},        // id -> {stars, best, plays, last}
    songs: {},          // id -> {level, stars: {level: stars}, plays}
    streak: { count: 0, lastDay: null },
    days: {},           // 'YYYY-MM-DD' -> {seconds, xp}
    notes: {},          // midi -> {hit, miss}
    skills: {},         // exercise type -> {hit, miss}
    badges: {},         // id -> date
    requests: [],       // {text, date}
    settings: {
      labels: true,
      colours: true,
      sound: true,
      dailyGoalMin: 5,
      pin: null,
      latency: { midi: 10, mic: 90, touch: 30 },
      setupDone: false,
      useMic: false,
      theme: 'auto',      // 'light' | 'dark' | 'auto' (follow the device)
      bg: 'cream',
      unlockAll: false,
    },
  };
}

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return migrate(JSON.parse(raw));
  } catch {
    /* fall through to a fresh profile */
  }
  return fresh();
}

export function migrate(s) {
  const base = fresh();
  const out = { ...base, ...s };
  out.settings = { ...base.settings, ...(s.settings || {}) };
  out.settings.latency = { ...base.settings.latency, ...((s.settings || {}).latency || {}) };
  out.streak = { ...base.streak, ...(s.streak || {}) };
  return out;
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((fn) => fn(state));
}

export function get() {
  return state;
}

export function settings() {
  return state.settings;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function update(fn) {
  fn(state);
  save();
}

export function today(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function dayBefore(day) {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() - 1);
  return today(d);
}

// --- levels -----------------------------------------------------------------
// Level n starts at 50 * n * (n - 1) XP: 0, 100, 300, 600, 1000, ...
export function levelFor(xp) {
  let n = 1;
  while (50 * (n + 1) * n <= xp) n++;
  const start = 50 * n * (n - 1);
  const next = 50 * (n + 1) * n;
  return { level: n, into: xp - start, span: next - start };
}

// --- practice ---------------------------------------------------------------
export function addPractice(seconds, day = today()) {
  update((s) => {
    const d = (s.days[day] ||= { seconds: 0, xp: 0 });
    d.seconds += seconds;
    touchStreak(s, day);
  });
}

function touchStreak(s, day) {
  if (s.streak.lastDay === day) return;
  s.streak.count = s.streak.lastDay === dayBefore(day) ? s.streak.count + 1 : 1;
  s.streak.lastDay = day;
}

// The streak shown: it lapses once a whole day is missed.
export function currentStreak(s = state, day = today()) {
  const last = s.streak.lastDay;
  if (last === day || last === dayBefore(day)) return s.streak.count;
  return 0;
}

export function addXp(n, day = today()) {
  update((s) => {
    s.xp += n;
    (s.days[day] ||= { seconds: 0, xp: 0 }).xp += n;
    touchStreak(s, day);
  });
}

export function recordNote(midi, ok, skill) {
  const n = (state.notes[midi] ||= { hit: 0, miss: 0 });
  ok ? n.hit++ : n.miss++;
  if (skill) {
    const k = (state.skills[skill] ||= { hit: 0, miss: 0 });
    ok ? k.hit++ : k.miss++;
  }
  // Saved with the next update(), to avoid writing on every note.
}

export function finishLesson(id, stars) {
  let first = false;
  update((s) => {
    const l = (s.lessons[id] ||= { stars: 0, best: 0, plays: 0 });
    first = l.plays === 0;
    l.plays++;
    l.stars = Math.max(l.stars, stars);
    l.last = today();
  });
  return first;
}

export function award(badge) {
  if (state.badges[badge]) return false;
  update((s) => (s.badges[badge] = today()));
  return true;
}

export function exportJson() {
  return JSON.stringify(state, null, 2);
}

export function importJson(text) {
  const parsed = JSON.parse(text);
  if (!parsed || parsed.v !== 1) throw new Error('Not a Charlie backup file');
  state = migrate(parsed);
  save();
}

export function reset() {
  const keep = state.settings;
  state = fresh();
  state.settings = keep;
  save();
}

// For tests.
export function _replace(s) {
  state = migrate(s);
  save();
}
