import '@fontsource/anton/latin-400.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource-variable/inter';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import './game.css';
import { $, controls, dialog, icon, menu, settings } from './ui.js';
import { maps } from './maps.js';
import { Match } from './sim.js';
import { load, save } from './profile.js';
import { Sound } from './audio.js';
import { Hud } from './hud.js';

const profile = load(),
  sound = new Sound(profile);
const keys = new Set();
const presses = new Set();
let page = 'play',
  match,
  graphics,
  hud,
  paused = false,
  loading = false;
let last,
  accumulator = 0,
  firing = false,
  aiming = false,
  tap = false,
  yaw = 0,
  pitch = 0;
const locked = () => document.pointerLockElement === $('view');
const playing = () => match?.phase === 'live' && !paused;
const tick = 1 / 60;

function release() {
  keys.clear();
  presses.clear();
  firing = aiming = tap = false;
  if (locked()) document.exitPointerLock();
}
function capture() {
  if (!playing() || locked()) return;
  // Embedded browsers may deny capture. Mouse drag and arrow look still work.
  try {
    $('view')
      .requestPointerLock?.()
      ?.catch(() => {});
  } catch {
    /* use free cursor */
  }
}
function transition() {
  if (match.phase !== 'live') release();
  if (match.phase === 'buy') {
    yaw = pitch = 0;
    graphics.startRound(match);
    graphics.draw(match, 0);
  }
  hud.transition(match);
}
function ready() {
  match.skipBuy();
  transition();
  capture();
  sound.signal(true);
}
function pause() {
  if (!match || match.phase === 'over') return;
  paused = true;
  release();
  dialog(
    'Paused',
    `<div class="pause">
    <button class="primary" data-action="resume">Resume</button>
    <button data-action="controls">Controls</button><button data-action="settings">Settings</button>
    <button data-action="confirm">Leave match</button></div>`,
    false,
  );
}
function resume() {
  $('modal').close();
  paused = false;
  last = performance.now();
  capture();
}
function leave() {
  release();
  match = null;
  graphics?.clear();
  $('modal').close();
  paused = false;
  $('game').hidden = true;
  $('lobby').hidden = false;
  page = 'play';
  menu(profile, page);
}

async function deploy() {
  if (loading) return;
  loading = true;
  const map = maps[profile.map];
  dialog('Deploying', `<p>${map.name} &nbsp; / &nbsp; Hostage rescue</p><div class="loading"></div>`, false);
  try {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const { GameView } = await import('./renderer.js');
    graphics ??= new GameView($('view'));
    await graphics.load(map, profile.quality);
    match = new Match(map, profile.difficulty);
    hud = new Hud(profile);
    transition();
    $('lobby').hidden = true;
    $('game').hidden = false;
    $('modal').close();
    last = performance.now();
    accumulator = 0;
    requestAnimationFrame(frame);
  } catch (error) {
    console.error(error);
    leave();
    dialog(
      'Deployment failed',
      '<p>Unable to start the 3D renderer. Check that WebGL 2 and hardware acceleration are available, then try again.</p>',
    );
  } finally {
    loading = false;
  }
}

function frame(now) {
  if (!match || match.phase === 'over' || loading) return;
  // Catch up fixed ticks even on slow software renderers. A background tab
  // pauses on blur; discard only exceptional stalls such as OS sleep.
  const dt = Math.max(0, Math.min(1, (now - last) / 1000));
  last = now;
  if (!paused) {
    accumulator += dt;
    while (accumulator >= tick) {
      const phase = match.phase;
      graphics.captureTick(match);
      if (phase === 'live')
        look(
          (keys.has('ArrowRight') - keys.has('ArrowLeft')) * 12,
          (keys.has('ArrowDown') - keys.has('ArrowUp')) * 12,
        );
      match.step(tick, {
        yaw,
        pitch,
        forward: keys.has('KeyW') - keys.has('KeyS'),
        right: keys.has('KeyD') - keys.has('KeyA'),
        walk: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        fire: firing || tap || keys.has('Space'),
        aim: aiming,
        reload: keys.has('KeyR') || presses.has('KeyR'),
        use: keys.has('KeyE') || presses.has('KeyE'),
      });
      presses.clear();
      tap = false;
      for (const e of match.events) {
        if (e.type === 'shot') graphics.shot(e, match.view);
        sound.event(e);
        hud.event(e, match);
      }
      if (phase !== match.phase) transition();
      accumulator -= tick;
    }
    if (playing()) sound.listen(match.view, match.agents, dt);
    if (match.phase === 'live' || match.phase === 'result') {
      const view = match.view;
      const local = view === match.player;
      graphics.draw(
        match,
        Math.min(dt, 0.1),
        accumulator / tick,
        local ? yaw : view.yaw,
        local ? pitch : view.pitch,
      );
    }
    hud.update(match, dt, keys.has('Tab'), !locked(), graphics.motion.aim);
  }
  if (match.phase !== 'over') requestAnimationFrame(frame);
}

function closeDialog() {
  if (loading) return;
  if (paused) {
    if ($('modal').querySelector('[data-action="resume"]')) resume();
    else pause();
  } else $('modal').close();
}
function refresh() {
  save(profile);
  if (!match) menu(profile, page);
}
document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || loading) return;
  sound.unlock();
  sound.play('click');
  const { action, page: next, map, level, buy } = button.dataset;
  if (next) {
    page = next;
    menu(profile, page);
  }
  if (map !== undefined || level !== undefined) {
    if (map !== undefined) profile.map = Number(map);
    if (level !== undefined) profile.difficulty = Number(level);
    refresh();
    document.querySelector(map !== undefined ? `[data-map="${map}"]` : `[data-level="${level}"]`).focus();
  }
  if (buy && match?.buy(buy)) {
    sound.play('metal');
    graphics.draw(match, 0);
    hud.buy(match);
  }
  switch (action) {
    case 'deploy':
      deploy();
      break;
    case 'ready':
      ready();
      break;
    case 'leave':
      leave();
      break;
    case 'pause':
      pause();
      break;
    case 'resume':
      resume();
      break;
    case 'confirm':
      dialog(
        'Leave match?',
        `<p>This match won’t count toward your rank.</p>
      <div class="actions"><button data-action="pause">Cancel</button><button class="primary" data-action="leave">Leave</button></div>`,
      );
      break;
    case 'close':
      closeDialog();
      break;
    case 'settings':
      settings(profile);
      break;
    case 'controls':
      if (match) paused = true;
      controls();
      break;
    case 'audio':
      profile.muted = !profile.muted;
      sound.volume();
      refresh();
      break;
    case 'fullscreen':
      (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen?.()
      )?.catch(() =>
        dialog(
          'Fullscreen unavailable',
          '<p>Open Alpha One in a standalone browser window to use fullscreen.</p>',
        ),
      );
      break;
  }
});
$('modal').addEventListener('cancel', (e) => {
  e.preventDefault();
  closeDialog();
});
$('modal').addEventListener('input', (e) => {
  const key = e.target.dataset.setting;
  if (!key) return;
  profile[key] = Number(e.target.value);
  if (key === 'volume') {
    profile.muted = false;
    sound.volume();
  }
  if (key === 'quality' && match) resize();
  const output = e.target.parentElement.querySelector('output');
  if (output) output.value = e.target.value;
  refresh();
});
function look(x, y) {
  if (!match.player.alive) return;
  // Match sensitivity to the current lens, including midway through ADS.
  const zoom = Math.tan((graphics.motion.fov * Math.PI) / 360) / Math.tan((71 * Math.PI) / 360);
  const scale = (0.00045 + profile.sensitivity * 0.000037) * Math.min(1, zoom);
  yaw += x * scale;
  pitch = Math.max(-1.54, Math.min(1.54, pitch - y * scale));
  graphics.motion.look(x * scale, y * scale);
}
window.addEventListener('keydown', (e) => {
  if (loading || !match || $('modal').open || match.phase === 'over') return;
  if (e.code === 'Tab' && playing()) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    pause();
    return;
  }
  if (playing()) {
    keys.add(e.code);
    presses.add(e.code);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  if (match && !paused && !loading) pause();
});
function resize() {
  if (!match || loading) return;
  graphics.resize(profile.quality);
  if (paused || match.phase !== 'live') graphics.draw(match, 0);
}
window.addEventListener('resize', resize);
document.addEventListener('pointerlockchange', () => {
  if (locked() && !playing()) document.exitPointerLock();
  else if (!locked() && playing()) pause();
});
document.addEventListener('mousemove', (e) => {
  if (playing() && (locked() || e.buttons)) look(e.movementX, e.movementY);
});
$('view').addEventListener('contextmenu', (e) => e.preventDefault());
$('view').addEventListener('mousedown', (e) => {
  if (!playing()) return;
  sound.unlock();
  capture();
  if (!match.player.alive) {
    match.spectate(e.button === 2 ? -1 : 1);
    return;
  }
  if (e.button === 0) firing = tap = true;
  if (e.button === 2) aiming = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) firing = false;
  if (e.button === 2) aiming = false;
});
$('view').addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  leave();
  dialog(
    'Graphics interrupted',
    '<p>The browser lost its graphics context. Wait for recovery before deploying again.</p>',
  );
});
document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));
menu(profile);
