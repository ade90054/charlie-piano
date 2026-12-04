// The learning path: a winding trail of lessons, unit by unit.
import { loadCurriculum, lessonState, unitDone } from '../content.js';
import { get } from '../store.js';
import { go } from '../app.js';
import { topBar } from './topbar.js';
import { createMascot } from '../ui/mascot.js';

export async function pathScreen(root) {
  const c = await loadCurriculum();
  const s = get();
  const justDone = sessionStorage.getItem('charlie.justDone');
  sessionStorage.removeItem('charlie.justDone');

  root.innerHTML = `<section class="path-screen">${topBar()}<div class="trail"></div></section>`;
  const trail = root.querySelector('.trail');
  let current = null;
  let prevUnitDone = true;

  c.units.forEach((u, ui) => {
    const unit = document.createElement('div');
    unit.className = 'unit';
    unit.style.setProperty('--unit', u.colour);
    const locked = !prevUnitDone && !s.settings.unlockAll;
    unit.innerHTML = `
      <div class="unit-banner ${locked ? 'locked' : ''}">
        <div class="unit-num">Unit ${ui + 1}</div>
        <h2>${u.title}</h2>
        <p>${u.blurb}</p>
      </div>`;
    if (!u.lessons.length) {
      unit.insertAdjacentHTML('beforeend', `<div class="soon">🔒 Coming soon</div>`);
    }
    u.lessons.forEach((l, li) => {
      const st = lessonState(l.id);
      const stars = s.lessons[l.id]?.stars || 0;
      const node = document.createElement('div');
      node.className = `node-row`;
      // Swing left and right along a gentle S-curve.
      const off = Math.round(Math.sin(li * 1.1) * 28);
      node.style.setProperty('--off', `${off}%`);
      node.dataset.side = off > 5 ? 'right' : 'left';
      node.innerHTML = `
        <button class="node ${st} ${l.song ? 'song' : ''}" data-id="${l.id}" aria-label="${l.title}">
          <span class="node-icon">${st === 'locked' ? '🔒' : l.icon || '🎵'}</span>
        </button>
        <div class="node-label">${l.title}</div>
        <div class="node-stars">${st === 'done' ? [1, 2, 3].map((n) => `<span class="${n <= stars ? 'on' : ''}">★</span>`).join('') : ''}</div>`;
      const btn = node.querySelector('.node');
      btn.onclick = () => {
        if (st === 'locked') {
          btn.classList.remove('wobble');
          void btn.offsetWidth;
          btn.classList.add('wobble');
          return;
        }
        go('#lesson/' + l.id);
      };
      if (st === 'open' && !current) current = node;
      unit.appendChild(node);
    });
    trail.appendChild(unit);
    prevUnitDone = unitDone(u, s) || !u.lessons.length;
  });

  if (current) {
    current.classList.add('current');
    const m = document.createElement('div');
    // Charlie stands on the side of the lesson that has room.
    m.className = 'path-mascot' + (current.dataset.side === 'right' ? ' on-left' : '');
    current.appendChild(m);
    createMascot(m, { size: 'sm' }).say('Start!');
    if (justDone) current.classList.add('unlocking');
    requestAnimationFrame(() => current.scrollIntoView({ block: 'center', inline: 'nearest', behavior: justDone ? 'smooth' : 'auto' }));
  }
}
