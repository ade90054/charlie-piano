// Settings, the last tab in the bottom bar. Changes apply straight away.
import { get, update, reset } from '../store.js';
import { BACKGROUNDS, resolvedTheme } from '../theme.js';
import { go } from '../app.js';

const THEMES = [
  { id: 'light', icon: '☀️', label: 'Light' },
  { id: 'dark', icon: '🌙', label: 'Dark' },
  { id: 'auto', icon: '📱', label: 'Same as device' },
];

const TOGGLES = [
  { k: 'labels', label: 'Letters on keys and notes' },
  { k: 'colours', label: 'Rainbow note colours' },
  { k: 'sound', label: 'App sounds' },
];

export function settingsScreen(root) {
  const draw = () => {
    const s = get().settings;
    const mode = resolvedTheme(s);
    root.innerHTML = `
      <section class="settings-screen">
        <header class="plain-top"><h1>Settings</h1></header>
        <h3>Theme</h3>
        <div class="segmented" role="radiogroup" aria-label="Theme">
          ${THEMES.map(
            (t) => `<button role="radio" aria-checked="${s.theme === t.id}" class="${s.theme === t.id ? 'on' : ''}" data-mode="${t.id}">
              <span>${t.icon}</span>${t.label}</button>`
          ).join('')}
        </div>
        <h3>Background colour</h3>
        <div class="swatches" role="radiogroup" aria-label="Background colour">
          ${Object.entries(BACKGROUNDS)
            .map(
              ([id, b]) => `<button role="radio" aria-checked="${s.bg === id}" class="swatch ${s.bg === id ? 'on' : ''}" data-swatch="${id}">
                <span class="dot" style="background:${b[mode]}"></span><small>${b.name}</small></button>`
            )
            .join('')}
        </div>
        <h3>Playing</h3>
        <div class="card settings">
          ${TOGGLES.map(
            (t) => `<label class="switch"><input type="checkbox" data-k="${t.k}" ${s[t.k] ? 'checked' : ''}><span>${t.label}</span></label>`
          ).join('')}
          <button class="btn ghost open-setup">🎹 Set up my piano</button>
        </div>
        <h3>Progress</h3>
        <div class="card settings">
          <p class="hint">Start again from the very first lesson. Your settings stay as they are.</p>
          <button class="btn danger open-reset">🗑️ Reset all progress</button>
        </div>
        <dialog class="confirm" aria-labelledby="reset-title">
          <h2 id="reset-title">Reset all progress?</h2>
          <p>This wipes Charlie's stars, XP and level, his streak, his badges and his practice history.
            It can't be undone.</p>
          <p class="keep">Theme, colours and piano setup are kept.</p>
          <div class="confirm-actions">
            <button class="btn ghost cancel" autofocus>Keep my progress</button>
            <button class="btn danger do-reset">Reset everything</button>
          </div>
        </dialog>
      </section>`;

    root.querySelectorAll('[data-mode]').forEach((b) => {
      b.onclick = () => {
        update((st) => (st.settings.theme = b.dataset.mode));
        draw();
      };
    });
    root.querySelectorAll('[data-swatch]').forEach((b) => {
      b.onclick = () => {
        update((st) => (st.settings.bg = b.dataset.swatch));
        draw();
      };
    });
    root.querySelectorAll('.switch input').forEach((cb) => {
      cb.onchange = () => update((st) => (st.settings[cb.dataset.k] = cb.checked));
    });
    const dialog = root.querySelector('dialog.confirm');
    root.querySelector('.open-reset').onclick = () => dialog.showModal();
    root.querySelector('.cancel').onclick = () => dialog.close();
    dialog.onclick = (e) => e.target === dialog && dialog.close(); // tap outside the box
    root.querySelector('.do-reset').onclick = () => {
      reset();
      sessionStorage.removeItem('charlie.justDone');
      dialog.close();
      go('#path');
    };
    root.querySelector('.open-setup').onclick = () => {
      sessionStorage.setItem('charlie.from', '#settings');
      go('#setup');
    };
  };
  draw();
}
