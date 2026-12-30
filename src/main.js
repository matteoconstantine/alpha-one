import '@fontsource/anton/latin-400.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource-variable/inter';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import './game.css';
import { $, career, dialog, icon, menu, settings } from './ui.js';
import { maps } from './maps.js';
import { Match, MODES } from './sim.js';
import { load, save } from './profile.js';
import { Sound } from './audio.js';
import { Hud } from './hud.js';
import { closeTactical, openMap, openReplay } from './tactical.js';

const profile = load(),
  sound = new Sound(profile);
const keys = new Set();
const presses = new Set();
const playKeys = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyC',
  'KeyE',
  'KeyR',
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'ArrowUp',
  'ArrowRight',
  'ArrowDown',
  'ArrowLeft',
  'Digit1',
  'Digit2',
  'Space',
  'Tab',
  'KeyQ',
]);
let match,
  graphics,
  hud,
  frameId,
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
    yaw = match.player.yaw;
    pitch = match.player.pitch;
    graphics.startRound(match);
    graphics.draw(match, 0);
  }
  hud.transition(match);
  sound.scene(match.phase, match);
}
function ready() {
  if (match?.phase !== 'buy' || paused) return;
  match.skipBuy();
  transition();
  capture();
  sound.signal(true);
}
function showMap() {
  if (!match || match.phase === 'over') return;
  paused = true;
  release();
  sound.scene('paused', match);
  openMap(match, () => sound.event({ type: 'order', accepted: true }));
}
function pause() {
  if (!match || match.phase === 'over') return;
  paused = true;
  release();
  sound.scene('paused', match);
  dialog(
    'Paused',
    `<div class="pause">
    <button class="primary" data-action="resume">Resume</button>
    <button data-action="settings">Settings</button>
    <button data-action="confirm">Leave match</button></div>`,
    false,
  );
}
function resume() {
  $('modal').close();
  paused = false;
  last = performance.now();
  sound.scene(match.phase, match);
  capture();
}
function leave() {
  release();
  cancelAnimationFrame(frameId);
  match = null;
  hud = null;
  graphics?.clear();
  closeTactical();
  $('modal').close();
  sound.scene('lobby');
  paused = false;
  $('round').replaceChildren();
  $('board').replaceChildren();
  $('hud').hidden = $('round').hidden = $('board').hidden = true;
  $('game').hidden = true;
  $('lobby').hidden = false;
  menu(profile);
}

async function deploy() {
  if (loading) return;
  loading = true;
  const map = maps.find((m) => m.id === profile.map);
  sound.scene('loading');
  dialog(
    'Deploying',
    `<p>${map.name} · ${map.district}</p><p>${MODES[profile.mode]}</p><div class="loading"></div>`,
    false,
  );
  try {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const { GameView } = await import('./renderer.js');
    graphics ??= new GameView($('view'), profile);
    await graphics.load(map, profile.mode);
    match = new Match(map, profile.difficulty, Math.random, { mode: profile.mode, role: profile.role });
    hud = new Hud(profile);
    transition();
    $('lobby').hidden = true;
    $('game').hidden = false;
    $('modal').close();
    last = performance.now();
    accumulator = 0;
    frameId = requestAnimationFrame(frame);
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
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        crouch: keys.has('KeyC') || keys.has('ControlLeft') || keys.has('ControlRight'),
        slot: presses.has('Digit1') ? 1 : presses.has('Digit2') ? 2 : 0,
        fire: firing || tap || keys.has('Space') || presses.has('Space'),
        aim: aiming,
        reload: keys.has('KeyR') || presses.has('KeyR'),
        use: keys.has('KeyE') || presses.has('KeyE'),
        mark: presses.has('KeyQ'),
      });
      presses.clear();
      tap = false;
      if (phase === 'live') hud.log.step(match, tick);
      for (const e of match.events) {
        if (e.type === 'shot') graphics.shot(e, match.view);
        sound.event(e);
        hud.event(e, match);
      }
      if (phase !== match.phase) transition();
      accumulator -= tick;
    }
    if (playing()) sound.listen(match, dt);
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
  if (match.phase !== 'over') frameId = requestAnimationFrame(frame);
}

function closeDialog() {
  if (loading) return;
  closeTactical();
  if ($('modal').querySelector('#replay')) {
    $('modal').close();
    return;
  }
  if (paused) {
    if ($('modal').querySelector('[data-action="resume"]')) resume();
    else if ($('modal').querySelector('#tactical') && match?.phase === 'live') resume();
    else if ($('modal').querySelector('#tactical')) {
      $('modal').close();
      paused = false;
      last = performance.now();
      sound.scene(match.phase, match);
    } else pause();
  } else $('modal').close();
}
document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || loading) return;
  sound.unlock();
  sound.play('click');
  const { action, mode, role, map, level, buy } = button.dataset;
  if (button.closest('#play') && !action && !match) {
    if (mode) profile.mode = mode;
    if (role) profile.role = role;
    if (map !== undefined) profile.map = maps[Number(map)].id;
    if (level !== undefined) profile.difficulty = Number(level);
    save(profile);
    menu(profile);
  }
  if (buy && match?.buy(buy)) {
    sound.play('metal');
    if (match.player.weapon === buy) graphics.draw(match, 0);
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
    case 'map':
      showMap();
      break;
    case 'intel':
      if (!match) {
        const map = maps.find((m) => m.id === profile.map);
        openMap(
          new Match(map, profile.difficulty, Math.random, { mode: profile.mode, role: profile.role }),
          null,
        );
      }
      break;
    case 'replay':
      if (match?.phase === 'over') openReplay(match, hud.log);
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
      if (match) {
        paused = true;
        release();
      }
      settings(profile);
      if (match) sound.scene('paused', match);
      break;
    case 'career':
      if (!match) career(profile);
      break;
    case 'fullscreen':
      (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen?.()
      )?.catch(() =>
        dialog(
          'Fullscreen unavailable',
          '<p>Run Open Strike in a standalone browser window to use fullscreen.</p>',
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
  profile[key] = e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value);
  if (['volume', 'music', 'effects', 'muted'].includes(key)) sound.volume();
  if (graphics) graphics.settings = profile;
  const output = e.target.parentElement.querySelector('output');
  if (output) output.value = e.target.value;
  save(profile);
});
function look(x, y) {
  if (!match.player.alive) return;
  // Match sensitivity to the current lens, including midway through ADS.
  const zoom = Math.tan((graphics.motion.fov * Math.PI) / 360) / Math.tan((71 * Math.PI) / 360);
  const scale = (0.00045 + profile.sensitivity * 0.000037) * Math.min(1, zoom);
  yaw += x * scale;
  pitch = Math.max(-1.54, Math.min(1.54, pitch - y * scale * (profile.invert ? -1 : 1)));
  graphics.motion.look(x * scale, y * scale);
}
window.addEventListener('keydown', (e) => {
  if (loading || !match || $('modal').open || match.phase === 'over' || e.altKey || e.metaKey) return;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault();
    if (!e.repeat) pause();
    return;
  }
  if (e.code === 'KeyM' && match.phase !== 'over') {
    e.preventDefault();
    if (!e.repeat) showMap();
    return;
  }
  if (match.phase === 'buy' && e.code === 'KeyQ') return;
  if (!playing() || !playKeys.has(e.code)) return;
  e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  presses.add(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  if (match && !paused && !loading) pause();
});
function resize() {
  if (!match || loading) return;
  graphics.resize();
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
sound.scene('lobby');
