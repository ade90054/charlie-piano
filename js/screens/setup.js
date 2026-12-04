// "Set up my piano": choose how the app hears the piano and test it.
import { input } from '../input/input.js';
import { startMidi, midiSupported, midiDevices } from '../input/midi.js';
import { startMic, stopMic, micRunning } from '../input/mic.js';
import { unlockAudio } from '../audio/synth.js';
import { update, settings } from '../store.js';
import { name } from '../music.js';
import { createKeyboard } from '../ui/keyboard.js';
import { createMascot } from '../ui/mascot.js';
import { go, onLeave } from '../app.js';

export async function setupScreen(root) {
  root.innerHTML = `
    <section class="setup">
      <header class="plain-top"><button class="back" aria-label="Back">←</button><h1>Set up my piano</h1></header>
      <div class="mascot-spot"></div>
      <div class="cards">
        <div class="card src midi">
          <div class="src-icon">🔌</div>
          <div><h3>Keyboard cable (MIDI)</h3><p class="st"></p></div>
          <button class="btn small ghost connect-midi">Look again</button>
        </div>
        <div class="card src mic">
          <div class="src-icon">🎤</div>
          <div><h3>Microphone</h3><p class="st"></p></div>
          <button class="btn small toggle-mic"></button>
        </div>
        <div class="meter"><span></span></div>
        <div class="heard">Play a note on your piano…</div>
      </div>
      <div class="actions"><button class="btn primary done">All done!</button></div>
      <div class="kb-spot"></div>
    </section>`;
  const $ = (s) => root.querySelector(s);
  const mascot = createMascot($('.mascot-spot'), { size: 'sm' });
  const kb = createKeyboard($('.kb-spot'), { from: 48, to: 72 });
  await unlockAudio();

  const refresh = () => {
    const devs = midiDevices();
    $('.midi .st').innerHTML = !midiSupported()
      ? 'This browser can’t use MIDI. Try Chrome.'
      : devs.length
        ? `<b class="okc">Connected:</b> ${devs.join(', ')}`
        : 'Not found. Plug your keyboard in with a USB cable (and an OTG adaptor on a phone).';
    $('.midi').classList.toggle('on', devs.length > 0);
    $('.mic').classList.toggle('on', micRunning());
    $('.mic .st').innerHTML = micRunning()
      ? '<b class="okc">Listening.</b> Best for pianos without a cable. Keep the room quiet!'
      : 'Lets the app listen to any piano.';
    $('.toggle-mic').textContent = micRunning() ? 'Turn off' : 'Turn on';
    $('.meter').hidden = !micRunning();
    mascot.say(
      devs.length
        ? 'Your keyboard is plugged in. Play a note!'
        : micRunning()
          ? "I'm listening! Play one note at a time."
          : 'How should I hear your piano?'
    );
  };

  const offs = [
    input.on('sources', refresh),
    input.on('noteon', ({ midi, source }) => {
      $('.heard').innerHTML = `I heard <b>${name(midi, true)}</b> <small>(${source === 'mic' ? 'microphone' : source === 'midi' ? 'cable' : 'screen'})</small>`;
      mascot.cheer();
    }),
    input.on('level', ({ peak }) => {
      $('.meter span').style.width = Math.min(100, Math.sqrt(peak) * 140) + '%';
    }),
  ];
  onLeave(() => {
    offs.forEach((f) => f());
    kb.destroy();
  }, root);

  $('.connect-midi').onclick = async () => {
    await startMidi();
    refresh();
  };
  $('.toggle-mic').onclick = async () => {
    if (micRunning()) {
      stopMic();
      update((s) => (s.settings.useMic = false));
    } else {
      const ok = await startMic();
      if (!ok) alert('The microphone could not start. Check that the app is allowed to use it.');
      update((s) => (s.settings.useMic = ok));
    }
    refresh();
  };
  $('.back').onclick = $('.done').onclick = () => {
    update((s) => (s.settings.setupDone = true));
    go(sessionStorage.getItem('charlie.from') || '#path');
    sessionStorage.removeItem('charlie.from');
  };

  await startMidi();
  refresh();
}
