import {
  Check,
  ChevronRight,
  ChevronsRight,
  HeartPulse,
  Keyboard,
  Maximize,
  Settings,
  Shield,
  Timer,
  UserRoundCheck,
  UsersRound,
  Volume2,
  X,
  createElement,
} from 'lucide';
import { maps } from './maps.js';
import { DIFFICULTIES, MODES } from './sim.js';
import { assignments, locationName, rank } from './profile.js';

export const $ = (id) => document.getElementById(id);
const icons = {
  Check,
  ChevronRight,
  ChevronsRight,
  HeartPulse,
  Keyboard,
  Maximize,
  Settings,
  Shield,
  Timer,
  UserRoundCheck,
  UsersRound,
  Volume2,
  X,
};
export const icon = (name) => createElement(icons[name], { 'aria-hidden': true }).outerHTML;
export const money = (value) => '$' + value.toLocaleString('en-US');
export function time(seconds) {
  const n = Math.ceil(seconds);
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
}

function badge(level) {
  return `<svg viewBox="0 0 52 54" class="badge" aria-hidden="true">
    <path fill="#262822" stroke="${level > 0 ? '#f9b454' : '#b4afa0'}" stroke-width="2"
      d="M3 9 26 3l23 6-4 28-19 14L7 37z"/>
    <path fill="#494a40" d="M26 6 6 11l4 24 16 12z"/>
    <path fill="#f9b454" d="m26 7 2.5 5.9 6.5.7-5.1 4.2 1.7 6.3-5.6-3.4-5.6 3.4 1.6-6.3-5-4.2 6.5-.7z"/>
    <path fill="#efede1" d="m10 20 16 9 16-9-1 6-15 9-15-9zm2 10 14 8 14-8-1 5-13 9-13-9z"/>
  </svg>`;
}

function stripes(n) {
  return `<svg class="difficulty" viewBox="0 0 24 23" aria-hidden="true">${Array.from(
    { length: n },
    (_, i) => `<path d="M2 17l10 -5 10 5v4L12 16 2 21Z" transform="translate(0 ${-i * 5.5})"/>`,
  ).join('')}</svg>`;
}

const briefs = {
  rescue: 'Escort the hostage to extraction or eliminate the Hostiles.',
  attack: 'Plant at A or B and hold the site.',
  defend: 'Guard both sites or defuse the bomb.',
};

export function menu(profile) {
  const r = rank(profile.rating);
  $('profile').setAttribute('aria-label', `Career · Skill rank: ${r.name}`);
  $('profile').innerHTML =
    `${badge(r.level)}<span><small>Skill rank</small>${r.name}</span>${icon('ChevronRight')}`;
  if (!$('modes').children.length) {
    $('modes').innerHTML = Object.entries(MODES)
      .map(
        ([id, name]) =>
          `<button data-mode="${id}">${icon(id === 'rescue' ? 'UserRoundCheck' : 'Timer')}${name}</button>`,
      )
      .join('');
    $('maps').innerHTML = maps
      .map(
        (m, i) => `<button data-map="${i}" style="--image:url('/art/${m.id}.webp')" title="${m.district}">
      <span class="tick">${icon('Check')}</span><strong>${m.name}</strong><small>${m.climate}</small></button>`,
      )
      .join('');
    $('levels').innerHTML = DIFFICULTIES.map(
      ({ name }, i) => `<button data-level="${i}">${stripes(i + 1)}${name}</button>`,
    ).join('');
  }
  const defusal = profile.mode === 'defusal';
  $('roles').hidden = !defusal;
  $('brief').textContent = briefs[defusal ? profile.role : 'rescue'];
  for (const [key, value] of Object.entries({
    map: maps.findIndex((m) => m.id === profile.map),
    level: profile.difficulty,
    mode: profile.mode,
    role: profile.role,
  })) {
    for (const button of document.querySelectorAll(`#play [data-${key}]`))
      button.setAttribute('aria-pressed', button.dataset[key] === String(value));
  }
}

export function dialog(title, content, close = true) {
  const modal = $('modal');
  modal.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2>${
    close ? `<button class="icon" data-action="close" aria-label="Close">${icon('X')}</button>` : ''
  }</div>${content}`;
  if (!modal.open) modal.showModal();
  else modal.querySelector('button')?.focus({ preventScroll: true });
  modal.scrollTop = 0;
}

export function career(profile) {
  const r = rank(profile.rating);
  const stats = {
    Matches: profile.matches,
    Wins: profile.wins,
    'K / D': (profile.kills / Math.max(1, profile.deaths)).toFixed(2),
    Rescues: profile.rescues,
    Plants: profile.plants,
    Defuses: profile.defuses,
  };
  const matches = profile.history
    .map(
      ({ map, difficulty, score, mode, role, delta }) =>
        `<div class="history">
      <b class="${score[0] > score[1] ? 'win' : 'loss'}">${score.join(' : ')}</b>
      <div>${locationName(map)}<small>${MODES[mode]}${mode === 'defusal' ? ' · ' + role : ''}</small></div>
      <small>${DIFFICULTIES[difficulty].name}</small>
      <span>${delta >= 0 ? '+' : ''}${delta} RP</span>
    </div>`,
    )
    .join('');
  dialog(
    'Career',
    `<section id="career" aria-label="Local profile">
    <div class="rank">${badge(r.level)}<div><small>Local profile</small>${r.name}
      <span>${profile.rating} RP</span>
      <progress aria-label="Rank progress" value="${r.next ? r.progress : 100}" max="100"></progress>
      <small>${r.next ? `${100 - r.progress} RP to ${r.next}` : 'Highest rank'}</small></div></div>
    <div class="stats">${Object.entries(stats)
      .map(([k, v]) => `<div>${v}<small>${k}</small></div>`)
      .join('')}</div>
    <div class="label">Assignment medals</div>
    <div class="medals">${maps
      .flatMap((map) =>
        assignments.map((role) => {
          const medal = profile.medals[`${map.id}/${role}`];
          return `<div>${map.name}<small>${role}</small><b>${medal == null ? '—' : DIFFICULTIES[medal].name}</b></div>`;
        }),
      )
      .join('')}</div>
    <div class="label">Match history</div>
    ${matches || '<p>Complete a match to earn rank points and see your results here.</p>'}
  </section>`,
  );
}

const bindings = [
  ['Move', 'W A S D'],
  ['Look', 'Mouse / Arrows'],
  ['Sprint · hold', 'Shift'],
  ['Crouch · hold', 'C / Ctrl'],
  ['Fire', 'LMB / Space'],
  ['Aim · hold', 'RMB'],
  ['Primary / Pistol', '1 / 2'],
  ['Reload', 'R'],
  ['Escort hostage', 'E'],
  ['Plant / Defuse · hold', 'E'],
  ['Scoreboard · hold', 'Tab'],
  ['Tactical map', 'M'],
  ['Mark / rally', 'Q'],
  ['Spectate next / previous', 'LMB / RMB'],
  ['Pause', 'Esc / P'],
  ['Capture mouse', 'Click'],
];
export function settings(profile) {
  const slider = (key, label, min, max = 100) => `<div class="slider">
    <label for="${key}">${label}</label><output for="${key}">${profile[key]}</output>
    <input id="${key}" type="range" data-setting="${key}" min="${min}" max="${max}" value="${profile[key]}"/>
  </div>`;
  const toggle = (key, label) =>
    `<label>${label} <input type="checkbox" data-setting="${key}" ${profile[key] ? 'checked' : ''}></label>`;
  dialog(
    'Settings',
    `<section id="settings">
    <div class="audio-line">
      <div class="label">${icon('Volume2')} Audio</div>
      ${toggle('muted', 'Mute sound')}
    </div>
    ${slider('volume', 'Master volume', 0)}
    ${slider('music', 'Music', 0)}
    ${slider('effects', 'Effects', 0)}
    <div class="label">${icon('Keyboard')} Controls</div>
    ${slider('sensitivity', 'Mouse sensitivity', 1)}
    ${slider('fov', 'Field of view', 60, 90)}
    <div class="toggles">${toggle('invert', 'Invert look')}${toggle('steady', 'Reduce camera motion')}${toggle('contrast', 'High-contrast crosshair')}</div>
    <div class="keys">${bindings.map(([name, key]) => `<div>${name}<kbd>${key}</kbd></div>`).join('')}</div>
    <button class="primary" data-action="close">Done</button>
  </section>`,
  );
}
