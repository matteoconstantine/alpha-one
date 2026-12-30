import { $, icon, money, time } from './ui.js';
import { WEAPONS, DIFFICULTIES, EXIT_RADIUS, SITE_RADIUS, MODES, TEAMS, dispersion } from './sim.js';
import { offers, owns } from './equipment.js';
import { distance, bearing } from './spatial.js';
import { assignments, rank, record, save } from './profile.js';
import { MatchLog } from './recording.js';
import { callout } from './squad.js';
import { angle } from './spatial.js';

const teamColor = ['#a0ccea', '#ef976d'];
const team = (a) => `<b style="color:${teamColor[a.team]}">${a.name}</b>`;
const instructions = {
  rescue: 'Press <kbd>E</kbd> near the hostage and lead them to the extraction ring.',
  defend: 'Guard A and B. Hold <kbd>E</kbd> at a planted bomb to defuse it. A kit halves the time.',
  attack: 'Carry the case to A or B. Stand still and hold <kbd>E</kbd> to plant, then hold the site.',
};

function text(id, value) {
  if ($(id).textContent !== String(value)) $(id).textContent = value;
}
function radar(match) {
  const { map, agents, hostage, view, bomb } = match;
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
  ctx.lineWidth = 0.34;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 3.2px sans-serif';
  for (const zone of bomb ? map.sites : [map.exit]) {
    ctx.strokeStyle = hostage ? '#96e2ba' : bomb.site === zone ? '#f47954' : '#ffce84';
    ctx.fillStyle = '#181b1bbf';
    ctx.beginPath();
    ctx.arc(zone.x, zone.z, hostage ? EXIT_RADIUS : SITE_RADIUS, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    if (zone.id) {
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillText(zone.id, zone.x, zone.z + 0.22);
    }
  }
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
    ctx.fillStyle = a === view ? '#fff' : a === bomb?.carrier ? '#ffbe56' : teamColor[0];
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
  const marker = hostage || ((bomb.site || bomb.team === view.team) && bomb.position);
  if (marker) {
    ctx.fillStyle = bomb?.site ? '#ff704b' : '#ffb442';
    ctx.fillRect(marker.x - 1.05, marker.z - 1.05, 2.1, 2.1);
    ctx.strokeRect(marker.x - 1.05, marker.z - 1.05, 2.1, 2.1);
  }
  ctx.restore();
}

function objective(match) {
  const { hostage, bomb, map, view } = match;
  const el = $('objective');
  let label, goals;
  if (hostage) {
    label = !hostage.leader ? 'Hostage' : hostage.leader === view ? 'Extract' : 'Cover escort';
    goals = [hostage.leader ? map.exit : hostage];
  } else if (bomb.site) {
    label = `${view.team === bomb.team ? 'Hold' : 'Defuse'} at ${bomb.site.id}`;
    goals = [bomb.position];
  } else if (bomb.team === view.team && bomb.dropped) {
    label = 'Recover case';
    goals = [bomb.position];
  } else if (bomb.team === view.team && bomb.carrier !== view) {
    label = 'Cover carrier';
    goals = [bomb.carrier];
  } else {
    label = bomb.team === view.team ? 'Plant' : 'Defend';
    goals = map.sites;
  }
  const title =
    label + goals.map((g) => `<i>↑</i>${g.name ?? g.id ?? ''} ${Math.round(distance(view, g))} m`).join('');
  if (el.dataset.label !== title) {
    el.dataset.label = title;
    el.innerHTML = title;
  }
  for (const [i, goal] of goals.entries())
    el.children[i].style.transform = `rotate(${bearing(view, goal) - view.yaw}rad)`;
}

function prompt(match, freeMouse) {
  const { bomb, view: v, player: p } = match;
  if (match.canRescue) return '[E] Escort hostage';
  if (bomb?.user === v) return bomb.site ? 'Defusing' : 'Planting';
  if (bomb?.interaction(p)) return `Stand still · Hold E to ${bomb.site ? 'defuse' : 'plant'}`;
  if (v.reload) return 'Reloading';
  if (!v.ammo)
    return v.reserve ? '[R] Reload' : v.backup?.ammo ? `Switch to ${WEAPONS[v.backup.weapon].name}` : 'Empty';
  return freeMouse && p.alive ? 'Click to capture mouse · P to pause' : '';
}

function standings(match) {
  return TEAMS.map(
    (
      name,
      i,
    ) => `<table><thead><tr><th style="color:${teamColor[i]}">${name} &nbsp; ${match.score[i]}</th><th>K</th><th>A</th><th>D</th></tr></thead>
    <tbody>${match.agents
      .filter((a) => a.team === i)
      .map(
        (a) =>
          `<tr class="${a.alive ? '' : 'out'}"><td>${a.name}</td><td>${a.kills}</td><td>${a.assists}</td><td>${a.deaths}</td></tr>`,
      )
      .join('')}</tbody></table>`,
  ).join('');
}
export class Hud {
  constructor(profile) {
    this.profile = profile;
    this.log = new MatchLog();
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
    if (e.type === 'plant') this.feeds.push({ html: `Bomb planted · ${e.site.id}`, until: this.clock + 4 });
    if (e.type === 'escort')
      this.feeds.push({ html: `${team(e.agent)} is escorting the hostage`, until: this.clock + 4 });
    if ((e.type === 'drop' || e.type === 'pickup') && e.agent.team === 0)
      this.feeds.push({
        html: e.type === 'drop' ? 'Case dropped' : `${team(e.agent)} picked up the case`,
        until: this.clock + 4,
      });
    if (e.type === 'hit') {
      if (e.target === match.player) {
        this.damage = 0.42;
        this.hurt = angle(bearing(match.player, e.agent) - match.player.yaw);
      }
      if (e.agent === match.player) {
        this.hit = 0.18;
        $('hit').style.color = e.target.team === 1 ? 'white' : '#ff5633';
      }
    }
    if (e.type === 'order')
      this.radio = {
        text: e.accepted ? `Rally · ${callout(match.map, match.squad.rally)}` : 'No route for that mark',
        until: this.clock + 2.4,
      };
    if (e.type === 'contact')
      this.radio = {
        text: `${e.agent.name} · contact ${callout(match.map, e.position)}`,
        until: this.clock + 2.4,
      };
  }

  buy(match) {
    const p = match.player;
    $('round').innerHTML = `<div class="panel">
      <div class="eyebrow"><span class="bars"></span>Round ${match.round} &nbsp;/&nbsp; ${match.map.name} <span id="buytime">${time(match.timer)}</span></div>
      <div class="shop-head"><h2>Buy equipment</h2><b>${money(p.money)}</b></div>
      <div class="shop">${offers(p)
        .map((w) => {
          const owned = owns(p, w.id);
          return `<button data-buy="${w.id}" ${owned || p.money < w.price ? 'disabled' : ''} class="${owned ? 'owned' : ''}">
          <img class="item" src="/art/gear-${w.id}.webp" alt="">${w.name}<small>${owned ? 'Equipped' : money(w.price)}</small></button>`;
        })
        .join('')}</div>
      <div class="label">${MODES[match.mode]} · Allies${match.bomb ? ' / ' + match.role : ''}</div>
      <p>${instructions[match.role]}</p>
      <button data-action="ready" class="primary">Start round ${icon('ChevronsRight')}</button>
      <div class="help"><small>First to 4 · Friendly fire on</small><button data-action="map">Map <kbd>M</kbd></button><button data-action="pause">Pause <kbd>P</kbd></button></div></div>`;
  }

  transition(match) {
    const { phase, winner, score, reason, round } = match;
    const won = winner === 0;
    $('hud').hidden = phase !== 'live';
    $('round').hidden = phase === 'live';
    $('round').className = phase;
    $('board').hidden = true;
    if (phase === 'live') {
      this.log.begin(match);
      $('round').replaceChildren();
    } else if (phase === 'buy') {
      this.damage = this.hit = 0;
      this.feeds = [];
      this.buy(match);
    } else if (phase === 'result') {
      $('round').innerHTML =
        `<div class="result-banner"><div class="eyebrow">Round ${round} &nbsp; / &nbsp; ${reason}</div>
        <h2>Round ${won ? 'won' : 'lost'}</h2><b>${score.join(' &nbsp; : &nbsp; ')}</b>
        <small id="next"></small></div>`;
    } else if (phase === 'over') {
      const { delta } = record(this.profile, match);
      const saved = save(this.profile);
      const mine = this.log.total;
      const medal = this.profile.medals[`${match.map.id}/${match.role}`];
      $('round').innerHTML = `<div class="panel debrief">
        <div class="eyebrow">${match.map.name} / ${MODES[match.mode]} / ${DIFFICULTIES[match.difficulty].name}</div>
        <h2>${won ? 'Victory' : 'Defeat'} &nbsp; ${score.join(' : ')}</h2>
        <div class="stats">${[
          ['Shots', mine.shots],
          ['Hits', mine.hits],
          ['Kills', mine.kills],
          ['Headshots', mine.headshots],
          ['Damage', mine.damage],
        ]
          .map(([k, v]) => `<div>${v}<small>${k}</small></div>`)
          .join('')}</div>
        <div class="tables">${standings(match)}</div>
        <p>${rank(this.profile.rating).name} &nbsp; / &nbsp; ${this.profile.rating} RP (${delta >= 0 ? '+' : ''}${delta})${
          medal != null
            ? ` · ${assignments.includes(match.role) ? match.role : 'rescue'} medal ${DIFFICULTIES[medal].name}`
            : ''
        }${saved ? '' : ' · Local storage unavailable'}</p>
        <div class="actions"><button data-action="replay">Round replay</button><button data-action="leave">Main menu</button><button data-action="deploy" class="primary">Play again</button></div></div>`;
    }
  }

  update(match, dt, tab, freeMouse, aim) {
    this.clock += dt;
    if (match.phase === 'buy') return text('buytime', time(match.timer));
    if (match.phase === 'result') return text('next', `Next round in ${Math.ceil(match.timer)}`);
    if (match.phase !== 'live') return;
    const { view: v, player: p, agents, bomb } = match;
    $('board').hidden = !tab;
    if (tab && this.clock >= (this.nextBoard || 0)) {
      $('board').innerHTML =
        `<div class="panel"><div class="eyebrow">${MODES[match.mode]} / ${match.role}</div><h2>${match.map.name}</h2><div class="tables">${standings(match)}</div></div>`;
      this.nextBoard = this.clock + 0.2;
    }
    text('hp', v.hp);
    text('armor', v.armor);
    text('wallet', money(p.money));
    text('weapon', WEAPONS[v.weapon].name);
    const stance = [
      v.sprint ? 'Sprinting' : v.crouch > 0.5 ? 'Crouched' : '',
      v.kit ? 'Kit' : v === bomb?.carrier ? 'Case' : '',
      v.backup ? (v.weapon === 'pistol' ? '[1] Primary' : '[2] Pistol') : '',
    ];
    text('stance', stance.filter(Boolean).join(' · '));
    text('mag', v.ammo);
    text('reserve', `/ ${v.reserve}`);
    $('ammo').style.setProperty('--remaining', `${(v.ammo / WEAPONS[v.weapon].mag) * 100}%`);
    $('ammo').classList.toggle('low', v.ammo <= WEAPONS[v.weapon].mag * 0.22);
    $('vitals').classList.toggle('low', v.hp <= 30);
    text('timer', time(match.timer));
    text('number', bomb?.site ? `Site ${bomb.site.id}` : `Round ${match.round}`);
    $('timer').classList.toggle('urgent', !!bomb?.site || match.timer <= 10);
    for (const i of [0, 1]) {
      const el = $(i ? 'red' : 'blue');
      const alive = agents.filter((a) => a.team === i && a.alive).length;
      if (el.dataset.count !== `${match.score[i]}:${alive}`) {
        el.dataset.count = `${match.score[i]}:${alive}`;
        el.style.setProperty('--alive', `${alive * 20}%`);
        el.innerHTML = `${match.score[i]}<small>${TEAMS[i]} · ${alive}</small>`;
      }
    }
    objective(match);
    $('cross').style.setProperty('--gap', `${2 + dispersion(v) * 215}px`);
    $('cross').style.opacity = v.sprint || v.acting || !v.alive ? 0 : Math.max(0, 1 - aim * 1.45);
    this.damage = Math.max(0, this.damage - dt);
    this.hit = Math.max(0, this.hit - dt);
    $('damage').style.opacity = this.damage * 2;
    $('hit').style.opacity = this.hit > 0 ? 1 : 0;
    $('hurt').style.opacity = this.damage > 0 ? 1 : 0;
    $('hurt').style.transform = `translate(-50%, -50%) rotate(${this.hurt || 0}rad)`;
    $('cross').classList.toggle('contrast', !!this.profile.contrast);
    const radio = this.radio?.until > this.clock ? this.radio.text : '';
    text('radio', radio);
    text('prompt', prompt(match, freeMouse));
    $('interaction').hidden = bomb?.user !== v;
    if (bomb?.user === v) $('interaction').value = bomb.progress;
    text(
      'spectate',
      p.alive ? '' : v.alive ? `Spectating ${v.name}  /  Click to switch` : 'Allies eliminated',
    );
    this.feeds = this.feeds.filter((f) => f.until > this.clock);
    const feed = this.feeds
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
