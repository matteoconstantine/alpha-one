import { $, equipment, icon, items, money, time } from './ui.js';
import { WEAPONS, DIFFICULTIES, EXIT_RADIUS } from './sim.js';
import { rank, record, save } from './profile.js';

const teamName = ['Rescue', 'Captors'];
const teamColor = ['#67d8ff', '#ff8660'];
const team = (a) => `<b style="color:${teamColor[a.team]}">${a.name}</b>`;

function text(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value;
}
function radar(match) {
  const { map, agents, hostage, view } = match;
  const ctx = $('radar').getContext('2d');
  ctx.clearRect(0, 0, 340, 340);
  ctx.save();
  ctx.translate(170, 170);
  const scale = 304 / map.depth;
  ctx.scale(scale, scale);
  ctx.translate(-map.width / 2, -map.depth / 2);
  ctx.fillStyle = '#9db6c01c';
  ctx.fillRect(0, 0, map.width, map.depth);
  ctx.fillStyle = '#b5cad113';
  for (let x = 0; x < map.width; x += 5) ctx.fillRect(x, 0, 0.18, map.depth);
  for (let z = 0; z < map.depth; z += 5) ctx.fillRect(0, z, map.width, 0.18);
  ctx.fillStyle = '#95a8b168';
  ctx.strokeStyle = '#c2d7e088';
  ctx.lineWidth = 0.22;
  for (const b of map.blocks) {
    ctx.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    ctx.strokeRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
  }
  ctx.strokeStyle = '#64dcff';
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.arc(map.exit.x, map.exit.z, EXIT_RADIUS, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.save();
  ctx.translate(view.x, view.z);
  ctx.rotate(view.yaw);
  const cone = ctx.createLinearGradient(0, 0, 0, -14);
  cone.addColorStop(0, '#defcff75');
  cone.addColorStop(1, '#defcff00');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-11, -14);
  ctx.lineTo(11, -14);
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 0.32;
  ctx.strokeStyle = '#031823';
  for (const a of agents) {
    if (a.team || !a.alive) continue;
    ctx.save();
    ctx.translate(a.x, a.z);
    ctx.rotate(a.yaw);
    ctx.fillStyle = a === view ? '#fff' : '#52ceff';
    const r = a === view ? 1.95 : 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.65);
    ctx.lineTo(r, r);
    ctx.lineTo(0, r * 0.5);
    ctx.lineTo(-r, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#ffb442';
  ctx.fillRect(hostage.x - 1.15, hostage.z - 1.15, 2.3, 2.3);
  ctx.restore();
}

function standings(match) {
  return [0, 1]
    .map(
      (
        i,
      ) => `<table><thead><tr><th style="color:${teamColor[i]}">${teamName[i]} &nbsp; ${match.score[i]}</th><th>K</th><th>A</th><th>D</th></tr></thead>
    <tbody>${match.agents
      .filter((a) => a.team === i)
      .map(
        (a) =>
          `<tr class="${a.alive ? '' : 'out'}"><td>${a.name}</td><td>${a.kills}</td><td>${a.assists}</td><td>${a.deaths}</td></tr>`,
      )
      .join('')}</tbody></table>`,
    )
    .join('');
}
export class Hud {
  constructor(profile) {
    this.profile = profile;
    this.rescues = 0;
    this.feeds = [];
    this.clock = 0;
    $('board').hidden = true;
    $('vitals').innerHTML =
      `${icon('HeartPulse')}<span id="hp"></span>${icon('Shield')}<span id="armor"></span><small id="wallet"></small>`;
    $('ammo').innerHTML = `<small id="weapon"></small><span id="mag"></span><small id="reserve"></small>`;
    $('score').innerHTML =
      '<div id="blue"></div><div><small id="number"></small><span id="timer"></span></div><div id="red"></div>';
  }

  event(e, match) {
    if (e.type === 'kill') {
      this.feeds.push({
        html: `${team(e.agent)} <small>${WEAPONS[e.weapon].name}</small> ${team(e.target)}`,
        until: this.clock + 4,
      });
    }
    if (e.type === 'round' && e.reason === 'Hostage rescued' && match.hostage.leader === match.player)
      this.rescues++;
    if (e.type === 'hit') {
      if (e.target === match.player) this.damage = 0.42;
      if (e.agent === match.player) {
        this.hit = 0.18;
        $('hit').style.color = e.target.team === 1 ? 'white' : '#ff5633';
      }
    }
  }

  buy(match) {
    const p = match.player;
    $('round').innerHTML = `<div class="panel">
      <div class="eyebrow"><span class="bars"></span>Round ${match.round} &nbsp;/&nbsp; ${match.map.name} <span id="buytime">${time(match.timer)}</span></div>
      <div class="shop-head"><h2>Buy equipment</h2><b>${money(p.money)}</b></div>
      <div class="shop">${items
        .map((w, i) => {
          const owned = i === 3 ? p.armor === 100 : p.weapon === w.id;
          return `<button data-buy="${w.id}" ${owned || p.money < w.price ? 'disabled' : ''} class="${owned ? 'owned' : ''}">
          ${equipment(i)}${w.name}<small>${owned ? 'Equipped' : w.price ? money(w.price) : 'Free'}</small></button>`;
        })
        .join('')}</div>
      <p>First to 4 wins. Friendly fire is on. Press <kbd>E</kbd> near the hostage and return to the blue zone, or eliminate all captors.</p>
      <button data-action="ready" class="primary">Start round ${icon('ChevronsRight')}</button>
      <div class="help"><button data-action="controls">Controls</button><button data-action="pause">Pause</button></div></div>`;
  }

  transition(match) {
    const { phase, winner, score, reason, round } = match;
    const won = winner === 0;
    $('hud').hidden = phase !== 'live';
    $('round').hidden = phase === 'live';
    $('round').className = phase;
    $('board').hidden = true;
    if (phase === 'buy') {
      this.damage = this.hit = 0;
      this.feeds = [];
      this.buy(match);
    } else if (phase === 'result') {
      $('round').innerHTML =
        `<div class="result-banner"><div class="eyebrow">Round ${round} &nbsp; / &nbsp; ${reason}</div>
        <h2>Round ${won ? 'won' : 'lost'}</h2><b>${score.join(' &nbsp; : &nbsp; ')}</b>
        <small id="next"></small></div>`;
    } else if (phase === 'over') {
      const { delta } = record(this.profile, match, this.rescues);
      const saved = save(this.profile);
      $('round').innerHTML = `<div class="panel">
        <div class="eyebrow">${match.map.name} &nbsp; / &nbsp; ${DIFFICULTIES[match.difficulty].name}</div>
        <h2>${won ? 'Victory' : 'Defeat'} &nbsp; ${score.join(' : ')}</h2>
        <div class="tables">${standings(match)}</div>
        <p>${rank(this.profile.rating).name} &nbsp; / &nbsp; ${this.profile.rating} RP (${delta >= 0 ? '+' : ''}${delta})${saved ? '' : ' · Local storage unavailable'}</p>
        <div class="actions"><button data-action="leave">Main menu</button><button data-action="deploy" class="primary">Play again</button></div></div>`;
    }
  }

  update(match, dt, tab, freeMouse, aim) {
    this.clock += dt;
    if (match.phase === 'buy') return text('buytime', time(match.timer));
    if (match.phase === 'result') return text('next', `Next round in ${Math.ceil(match.timer)}`);
    if (match.phase !== 'live') return;
    const { view: v, player: p, agents, hostage: h } = match;
    $('board').hidden = !tab;
    if (tab && this.clock >= (this.nextBoard || 0)) {
      $('board').innerHTML =
        `<div class="panel"><h2>${match.map.name}</h2><div class="tables">${standings(match)}</div></div>`;
      this.nextBoard = this.clock + 0.2;
    }
    text('hp', v.hp);
    text('armor', v.armor);
    text('wallet', money(p.money));
    text('weapon', WEAPONS[v.weapon].name);
    text('mag', v.ammo);
    text('reserve', `/ ${v.reserve}`);
    $('ammo').style.setProperty('--remaining', `${(v.ammo / WEAPONS[v.weapon].mag) * 100}%`);
    $('ammo').classList.toggle('low', v.ammo <= WEAPONS[v.weapon].mag * 0.22);
    $('vitals').classList.toggle('low', v.hp <= 30);
    text('timer', time(match.timer));
    text('number', `Round ${match.round}`);
    for (const i of [0, 1]) {
      const el = $(i ? 'red' : 'blue');
      const alive = agents.filter((a) => a.team === i && a.alive).length;
      if (el.dataset.count !== `${match.score[i]}:${alive}`) {
        el.dataset.count = `${match.score[i]}:${alive}`;
        el.style.setProperty('--alive', `${alive * 20}%`);
        el.innerHTML = `${match.score[i]}<small>${alive} alive</small>`;
      }
    }
    const goal = h.leader ? match.map.exit : h;
    const angle = Math.atan2(goal.x - v.x, v.z - goal.z) - v.yaw;
    const distance = Math.round(Math.hypot(goal.x - v.x, goal.z - v.z));
    const label = h.leader ? (h.leader === p ? 'Extract' : 'Cover escort') : 'Hostage';
    const title = `${label} · ${distance} m`;
    if ($('objective').dataset.label !== title) {
      $('objective').dataset.label = title;
      $('objective').innerHTML = `<i>↑</i>${title}`;
    }
    $('objective').firstChild.style.transform = `rotate(${angle}rad)`;
    $('cross').style.setProperty('--gap', `${(v.aim ? 2 : 4) + v.recoil * 180}px`);
    $('cross').style.opacity = Math.max(0, 1 - aim * 1.45);
    this.damage = Math.max(0, this.damage - dt);
    this.hit = Math.max(0, this.hit - dt);
    $('damage').style.opacity = this.damage * 2;
    $('hit').style.opacity = this.hit > 0 ? 1 : 0;
    text(
      'prompt',
      match.canRescue
        ? '[E] Escort hostage'
        : v.reload
          ? 'Reloading'
          : !v.ammo
            ? v.reserve
              ? '[R] Reload'
              : 'Empty'
            : freeMouse
              ? 'Click to capture mouse · P to pause'
              : '',
    );
    text('spectate', p.alive ? '' : `Spectating ${v.name}  /  Click to switch`);
    const feed = this.feeds
      .filter((f) => f.until > this.clock)
      .slice(-4)
      .map((f) => `<div>${f.html}</div>`)
      .join('');
    if (feed !== this.lastFeed) {
      $('feed').innerHTML = feed;
      this.lastFeed = feed;
    }
    radar(match);
  }
}
