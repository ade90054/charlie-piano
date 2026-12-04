// "Me": level, stats, badges and this week's practice.
import { get, levelFor, currentStreak, today } from '../store.js';
import { topBar } from './topbar.js';

export const BADGES = {
  'first-lesson': { icon: '🎈', name: 'First Lesson', how: 'Finish a lesson' },
  'three-stars': { icon: '⭐', name: 'Superstar', how: 'Get 3 stars on a lesson' },
  'first-song': { icon: '🎵', name: 'First Song', how: 'Play a whole song' },
  'streak-3': { icon: '🔥', name: 'On Fire', how: 'Practise 3 days in a row' },
  'streak-7': { icon: '🏆', name: 'Week Warrior', how: 'Practise 7 days in a row' },
  'unit-u1': { icon: '🎹', name: 'Piano Basics', how: 'Finish Unit 1' },
  'unit-u2': { icon: '🎶', name: 'Melody Maker', how: 'Finish Unit 2' },
  'unit-u3': { icon: '🎸', name: 'Chord Champ', how: 'Finish Unit 3' },
  'unit-u4': { icon: '🙌', name: 'Both Hands', how: 'Finish Unit 4' },
  'unit-u5': { icon: '👑', name: 'Piano Man', how: 'Finish Unit 5' },
};

export function meScreen(root) {
  const s = get();
  const lv = levelFor(s.xp);
  const totalStars = Object.values(s.lessons).reduce((a, l) => a + (l.stars || 0), 0);
  const notes = Object.values(s.notes).reduce((a, n) => a + n.hit, 0);
  const days = [...Array(7)].map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = today(d);
    return { label: 'SMTWTFS'[d.getDay()], min: Math.round((s.days[key]?.seconds || 0) / 60), today: i === 6 };
  });
  const maxMin = Math.max(s.settings.dailyGoalMin, ...days.map((d) => d.min));

  root.innerHTML = `
    <section class="me">
      ${topBar()}
      <div class="card hero">
        <div class="big-level">${lv.level}</div>
        <div><h2>Level ${lv.level}</h2><p>${lv.span - lv.into} XP to level ${lv.level + 1}</p>
          <div class="lvbar wide"><span style="width:${(lv.into / lv.span) * 100}%"></span></div></div>
      </div>
      <div class="stats">
        <div class="stat"><b>${currentStreak()}</b><span>day streak 🔥</span></div>
        <div class="stat"><b>${totalStars}</b><span>stars ⭐</span></div>
        <div class="stat"><b>${notes}</b><span>right notes 🎯</span></div>
      </div>
      <h3>This week</h3>
      <div class="card week">
        ${days
          .map(
            (d) => `<div class="day ${d.today ? 'today' : ''} ${d.min >= s.settings.dailyGoalMin ? 'met' : ''}">
              <div class="col"><span style="height:${(d.min / maxMin) * 100}%"></span></div><small>${d.label}</small></div>`
          )
          .join('')}
      </div>
      <h3>Badges</h3>
      <div class="badges">
        ${Object.entries(BADGES)
          .map(
            ([id, b]) => `<div class="badge ${s.badges[id] ? 'got' : ''}" title="${b.how}">
              <span class="badge-icon">${s.badges[id] ? b.icon : '🔒'}</span><small>${b.name}</small></div>`
          )
          .join('')}
      </div>
    </section>`;
}
