import {
  Award,
  Check,
  ChevronRight,
  ChevronsRight,
  CircleDollarSign,
  Crosshair,
  HeartPulse,
  Keyboard,
  Maximize,
  Shield,
  Settings,
  Volume2,
  VolumeX,
  X,
  createElement,
} from 'lucide';
import { maps } from './maps.js';
import { DIFFICULTIES, WEAPONS, ARMOR_PRICE } from './sim.js';
import { rank } from './profile.js';

export const $ = (id) => document.getElementById(id);
const icons = {
  Award,
  Check,
  ChevronRight,
  ChevronsRight,
  CircleDollarSign,
  Crosshair,
  HeartPulse,
  Keyboard,
  Maximize,
  Shield,
  Settings,
  Volume2,
  VolumeX,
  X,
};
export const icon = (name) => createElement(icons[name]).outerHTML;
export const money = (value) => '$' + value.toLocaleString('en-US');
export const time = (seconds) => {
  const n = Math.ceil(seconds);
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
};

function badge(level) {
  return `<svg viewBox="0 0 50 50" class="badge" aria-hidden="true">
    <path fill="#1b252c" stroke="#a1b0b8" stroke-width="2" d="M5 12 25 3l20 9-4 24-16 11L9 36z"/>
    <path fill="#48545c" d="M25 6 8 14l4 20 13 10z"/>
    <path fill="#ff803d" d="m25 9 2 5 6 .6-4.6 3.7 1.5 5.6-4.9-3-5 3 1.6-5.6-4.6-3.7 6-.6z"/>
    <path fill="#dae0e3" d="m11 20 14 8 14-8-1 6-13 8-13-8zm2 10 12 7 12-7-1 4-11 8-11-8z"/>
    ${level > 0 ? `<path d="M5 12 25 3l20 9-4 24-16 11L9 36z" stroke="#ff803d" fill="none" stroke-width="3"/>` : ''}
    </svg>`;
}

function stripes(n) {
  return `<svg class="difficulty" viewBox="0 0 24 22" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<path d="M2 ${15 - i * 6}l10 -5 10 5v4L12 ${14 - i * 6} 2 ${19 - i * 6}Z" transform="translate(0 2)"/>`).join('')}</svg>`;
}
const categories = ['Sidearm', 'SMG', 'Rifle'];
export const items = [...Object.values(WEAPONS), { id: 'armor', name: 'Armor', price: ARMOR_PRICE }];
const silhouettes = [
  'M26 12h65l3 5v9H62l-9 12H40l-3 14H21l6-24-6-7zM42 27l-1 7h9l5-7z',
  'M3 17h9l18 6h9v-8h5v-4h13v5h27l4 4h19v7H85l-6 6H65l5 17H58l-5-17H43l-5 15H26l5-18-18-5v12H3z',
  'M2 17h12l10 6h13v-6h4v-6h15v7h26v4h26v5H83v4H64l7 15-12 5-8-18h-9l-6 14H25l5-17-11-1L3 39z',
  'M35 5h12l8 7 8-7h12l-3 13 5 7-3 26H36l-3-26 5-7zm6 21v3h28v-3zm0 8v3h28v-3z',
];
export const equipment = (i) =>
  `<svg viewBox="0 0 110 56" class="item" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${silhouettes[i]}"/></svg>`;

export function menu(profile, page = 'play') {
  document.querySelectorAll('.page').forEach((el) => (el.hidden = el.id !== page));
  document
    .querySelectorAll('nav button')
    .forEach((b) => b.classList.toggle('active', b.dataset.page === page));
  const r = rank(profile.rating);
  $('profile').innerHTML = `${badge(r.level)}<span><small>Skill rank</small>${r.name}</span>`;
  $('audio').innerHTML =
    `${icon(profile.muted ? 'VolumeX' : 'Volume2')} Audio ${profile.muted ? 'off' : 'on'}`;
  if (page === 'play') {
    $('maps').innerHTML = maps
      .map(
        (m, i) => `<button data-map="${i}" aria-pressed="${i === profile.map}"
      style="--image:url('/art/${m.id}.webp')" title="${m.climate}">
      <span class="tick">${icon('Check')}</span><strong>${m.name}</strong>
      <small>${i === 2 ? 'Subtropical' : 'Temperate'}</small></button>`,
      )
      .join('');
    $('levels').innerHTML = DIFFICULTIES.map(
      ({ name }, i) =>
        `<button data-level="${i}" aria-pressed="${profile.difficulty === i}">${stripes(i + 1)}${name}</button>`,
    ).join('');
  } else if (page === 'career') {
    const stats = {
      Matches: profile.matches,
      Wins: profile.wins,
      'K / D': (profile.kills / Math.max(profile.deaths, 1)).toFixed(2),
      Rescues: profile.rescues,
    };
    $('career').innerHTML =
      `<div class="eyebrow"><span class="bars"></span> Local profile</div><h1>Career</h1>
      <div class="rank">${badge(r.level)}<div>${r.name}<small>${profile.rating} RP &nbsp; / &nbsp; ${r.next ? `${100 - r.progress} RP to ${r.next}` : 'Highest rank'}</small>
      <progress value="${r.next ? r.progress : 100}" max="100"></progress></div></div>
      <div class="stats">${Object.entries(stats)
        .map(([k, v]) => `<div>${v}<small>${k}</small></div>`)
        .join('')}</div>
      <div class="label">Recent matches</div>
      ${profile.history.map((h) => `<div class="history"><b class="${h.score[0] > h.score[1] ? 'win' : 'loss'}">${h.score.join(' : ')}</b> ${maps[h.map].name} <small>${DIFFICULTIES[h.difficulty].name}</small><span>${h.delta >= 0 ? '+' : ''}${h.delta} RP</span></div>`).join('') || '<p>Complete a match to earn rank points.</p>'}`;
  } else {
    $('armory').innerHTML = `<div class="eyebrow"><span class="bars"></span> Field guide</div><h1>Armory</h1>
      <p>Buy equipment at the start of each round. Survive to keep it.</p>
      ${items.map((w, i) => `<div class="kit">${equipment(i)}<div>${w.name} <small>${i === 3 ? 'Absorbs 40% of damage' : `${categories[i]} · ${w.mag} rounds · ${w.reload}s reload`}</small></div><b>${w.price ? money(w.price) : 'Free'}</b></div>`).join('')}`;
  }
}

export function dialog(title, content, close = true) {
  const modal = $('modal');
  modal.innerHTML = `<div class="dialog-head"><h2>${title}</h2>${close ? `<button class="icon" data-action="close" aria-label="Close">${icon('X')}</button>` : ''}</div>${content}`;
  if (!modal.open) modal.showModal();
}

export function settings(profile) {
  const slider = (key, label, min) => `<label>${label}<output>${profile[key]}</output>
    <input type="range" data-setting="${key}" min="${min}" max="100" value="${profile[key]}"/></label>`;
  dialog(
    'Settings',
    `${slider('volume', 'Master volume', 0)}${slider('sensitivity', 'Mouse sensitivity', 1)}
    <label>Graphics<select data-setting="quality">${['Performance', 'High', 'Ultra'].map((v, i) => `<option value="${i}" ${i === profile.quality ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <button class="primary" data-action="close">Done</button>`,
  );
}

export function controls() {
  const keys = {
    'Move / Run': 'W A S D',
    Look: 'Mouse / Arrows',
    'Fire / Aim': 'LMB / RMB',
    Reload: 'R',
    'Walk quietly': 'Shift',
    'Escort hostage': 'E',
    Scoreboard: 'Tab',
    'Cycle spectator': 'Click',
    Pause: 'Esc / P',
  };
  dialog(
    'Controls',
    `<div class="keys">${Object.entries(keys)
      .map(([k, v]) => `<div>${k}<kbd>${v}</kbd></div>`)
      .join('')}</div>
    <p>Blue is your squad. Friendly fire is on. Press E near the hostage, then lead them to the blue extraction zone. First team to four rounds wins.</p>`,
  );
}
