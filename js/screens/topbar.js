// The strip along the top: streak, level and today's goal ring.
import { get, levelFor, currentStreak, today } from '../store.js';

export function topBar() {
  const s = get();
  const lv = levelFor(s.xp);
  const streak = currentStreak();
  const goal = s.settings.dailyGoalMin * 60;
  const done = s.days[today()]?.seconds || 0;
  const frac = Math.min(1, done / goal);
  const r = 15;
  const circ = 2 * Math.PI * r;
  return `
    <header class="topbar">
      <div class="chip streak ${streak ? 'lit' : ''}" title="Days in a row"><span class="flame">🔥</span>${streak}</div>
      <div class="chip level" title="Level">
        <span class="lv">Lv ${lv.level}</span>
        <span class="lvbar"><span style="width:${(lv.into / lv.span) * 100}%"></span></span>
      </div>
      <div class="chip goal ${frac >= 1 ? 'met' : ''}" title="Today's practice">
        <svg viewBox="0 0 36 36" class="ring"><circle cx="18" cy="18" r="${r}" class="track"/>
          <circle cx="18" cy="18" r="${r}" class="fill" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - frac)}"/></svg>
        <span>${frac >= 1 ? '✓' : Math.floor(done / 60) + '/' + s.settings.dailyGoalMin}</span>
      </div>
    </header>`;
}
