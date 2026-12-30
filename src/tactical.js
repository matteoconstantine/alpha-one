import './tactical.css';
import { EXIT_RADIUS, SITE_RADIUS } from './sim.js';
import { reviewFrame } from './recording.js';
import { callout } from './squad.js';
import { walkable } from './spatial.js';
import { $, dialog, time } from './ui.js';

const briefs = {
  blackridge:
    'Blackridge is a wet alpine waterworks. The tram depot and pump house give covered routes between the lower yard and the intake.',
  sunfall:
    'Sunfall is a subtropical marina quarter. The market and arcade cut from the fountain toward A and B without opening a straight lane to the hostage.',
};
const advice = {
  rescue: 'Lead the hostage to the extraction ring, or clear the Hostiles before the clock expires.',
  attack: 'Carry the case to A or B, plant, then hold the site through the countdown.',
  defend: 'Watch both sites. After a plant, hold E on the bomb; a kit halves the defuse.',
};

let stop = null;

export function closeTactical() {
  stop?.();
  stop = null;
}

function sizeFor(map, box) {
  const pad = 28;
  const scale = Math.min((box - pad * 2) / map.width, (box - pad * 2) / map.depth);
  return { pad, scale, w: map.width * scale, h: map.depth * scale };
}

function project(map, layout, p) {
  return [layout.pad + p.x * layout.scale, layout.pad + p.z * layout.scale];
}

function drawChart(ctx, map, layout, frame, extras = {}) {
  const { pad, scale, w, h } = layout;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = '#10181c';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.save();
  ctx.translate(pad, pad);
  ctx.fillStyle = '#1a2428';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#8aa0a833';
  ctx.lineWidth = 1;
  for (let x = 0; x <= map.width; x += 5) {
    ctx.beginPath();
    ctx.moveTo(x * scale, 0);
    ctx.lineTo(x * scale, h);
    ctx.stroke();
  }
  for (let z = 0; z <= map.depth; z += 5) {
    ctx.beginPath();
    ctx.moveTo(0, z * scale);
    ctx.lineTo(w, z * scale);
    ctx.stroke();
  }
  for (const room of map.ceilings ?? []) {
    ctx.fillStyle = '#24343a';
    ctx.fillRect(
      (room.x - room.w / 2) * scale,
      (room.z - room.d / 2) * scale,
      room.w * scale,
      room.d * scale,
    );
    ctx.fillStyle = '#d7e2e0';
    ctx.font = '600 11px Barlow Condensed, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(room.name ?? '', room.x * scale, room.z * scale);
  }
  for (const b of map.blocks) {
    ctx.fillStyle = b.kind === 'garden' || b.kind === 'fountain' ? '#2d4a3c' : '#6d7c80';
    ctx.fillRect((b.x - b.w / 2) * scale, (b.z - b.d / 2) * scale, b.w * scale, b.d * scale);
  }
  const zones = extras.hostage || frame?.hostage ? [map.exit] : map.sites;
  for (const zone of zones) {
    ctx.beginPath();
    ctx.strokeStyle = extras.hostage || frame?.hostage ? '#96e2ba' : '#ffce84';
    ctx.lineWidth = 2;
    ctx.arc(
      zone.x * scale,
      zone.z * scale,
      (frame?.hostage ? EXIT_RADIUS : SITE_RADIUS) * scale,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.font = '700 12px Barlow Condensed, sans-serif';
    ctx.fillText(zone.id ?? 'EX', zone.x * scale, zone.z * scale + 4);
  }
  ctx.restore();

  const mark = (p, color, yaw, radius = 6) => {
    const [x, y] = project(map, layout, p);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(yaw ?? 0);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 1.5);
    ctx.lineTo(radius, radius);
    ctx.lineTo(0, radius * 0.45);
    ctx.lineTo(-radius, radius);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  if (frame) {
    for (const a of frame.agents) {
      if (a.hp <= 0) continue;
      const team = a.id < 5 ? 0 : 1;
      if (!extras.reveal && team) continue;
      mark(
        a,
        extras.reveal ? (team ? '#ff8667' : '#86dbef') : a.id === extras.you ? '#fff' : '#86dbef',
        a.yaw,
      );
    }
    if (frame.hostage) mark(frame.hostage, '#96e2ba', 0, 5);
    if (frame.bag) {
      const [x, y] = project(map, layout, frame.bag);
      ctx.fillStyle = frame.site ? '#ff704b' : '#ffb442';
      ctx.fillRect(x - 5, y - 5, 10, 10);
    }
  }
  if (extras.rally) {
    const [x, y] = project(map, layout, extras.rally);
    ctx.strokeStyle = '#ffb537';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (extras.contact) {
    const [x, y] = project(map, layout, extras.contact);
    ctx.fillStyle = '#ffb537';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function liveFrame(match) {
  return {
    agents: match.agents.map(({ id, x, z, yaw, hp }) => ({ id, x, z, yaw, hp })),
    hostage: match.hostage && { x: match.hostage.x, z: match.hostage.z, hp: match.hostage.hp },
    bag: match.bomb?.position,
    site: match.bomb?.site?.id,
  };
}

export function openMap(match, onOrder) {
  closeTactical();
  const intel = !onOrder;
  const canOrder = !!onOrder && match.player.alive && ['buy', 'live'].includes(match.phase);
  dialog(
    intel ? 'Tactical briefing' : 'Tactical map',
    `<section id="tactical">
      <canvas id="chart" width="640" height="640" aria-label="North-up tactical map"></canvas>
      <div class="intel">
        <p>${briefs[match.map.id]}</p>
        <p>${advice[match.role]}</p>
        <p id="chart-note">${
          intel
            ? 'Study the covered rooms and sites before you deploy.'
            : canOrder
              ? 'Click open ground to rally two nearby squadmates for 16 seconds. Q marks the point you are looking at.'
              : 'You can review the map, but orders need a living operator.'
        }</p>
        <div class="actions">
          ${canOrder ? '<button data-clear>Clear rally</button>' : ''}
          <button class="primary" data-action="close">${intel ? 'Close' : 'Return'}</button>
        </div>
      </div>
    </section>`,
  );
  const canvas = $('chart');
  const ctx = canvas.getContext('2d');
  const layout = sizeFor(match.map, 640);
  const paint = () =>
    drawChart(ctx, match.map, layout, liveFrame(match), {
      you: match.view.id,
      hostage: !!match.hostage,
      rally: match.squad?.rally,
      contact: match.squad?.contact,
    });
  paint();
  const tick = intel ? null : setInterval(paint, 200);
  stop = () => tick && clearInterval(tick);
  canvas.addEventListener('click', (event) => {
    if (!canOrder) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 640;
    const z = ((event.clientY - rect.top) / rect.height) * 640;
    const p = { x: (x - layout.pad) / layout.scale, z: (z - layout.pad) / layout.scale };
    const note = $('chart-note');
    if (!walkable(match.map, p) || !match.squad.place(match, p)) {
      note.textContent = 'That point is blocked or no squadmate can reach it.';
      return;
    }
    note.textContent = `Rally at ${callout(match.map, p)} · ${match.squad.rally.responders.map((a) => a.name).join(', ')}`;
    onOrder();
    paint();
  });
  $('tactical')
    .querySelector('[data-clear]')
    ?.addEventListener('click', () => {
      match.squad.clear();
      $('chart-note').textContent = 'Rally cleared.';
      paint();
    });
}

export function openReplay(match, log) {
  if (match.phase !== 'over' || !log.rounds.length) return;
  closeTactical();
  dialog(
    'Round replay',
    `<section id="replay">
      <div class="replay-bar">
        <label>Round <select id="replay-round">${log.rounds
          .map((_, i) => `<option value="${i}">${i + 1}</option>`)
          .join('')}</select></label>
        <button data-play>Play</button>
        <input id="replay-seek" type="range" min="0" max="1000" value="0" />
        <output id="replay-clock">0:00</output>
      </div>
      <canvas id="chart" width="640" height="640" aria-label="After-action map"></canvas>
      <ol id="replay-events"></ol>
    </section>`,
  );
  const canvas = $('chart');
  const ctx = canvas.getContext('2d');
  const layout = sizeFor(match.map, 640);
  let round = log.rounds[0];
  let t = 0;
  let playing = false;
  let last = 0;
  let raf = 0;
  const events = $('replay-events');
  const seek = $('replay-seek');
  const clock = $('replay-clock');
  const play = $('replay').querySelector('[data-play]');

  const paint = () => {
    const frame = reviewFrame(round, t);
    drawChart(ctx, match.map, layout, frame, { reveal: true, hostage: !!frame.hostage });
    clock.value = time(t);
    seek.value = String(Math.round((t / Math.max(round.duration, 0.001)) * 1000));
  };
  const list = () => {
    events.innerHTML = round.events
      .map((e, i) => {
        const who = match.agents[e.agent]?.name ?? 'Squad';
        const target = e.target != null ? match.agents[e.target]?.name : '';
        const label =
          e.type === 'kill'
            ? `${who} eliminated ${target}${e.head ? ' · headshot' : ''}`
            : e.type === 'plant'
              ? `Planted at ${e.site}`
              : e.type[0].toUpperCase() + e.type.slice(1);
        return `<li><button data-event="${i}">${time(e.t)} · ${label}</button></li>`;
      })
      .join('');
  };
  const step = (now) => {
    if (!playing) return;
    t = Math.min(round.duration, t + (now - last) / 1000);
    last = now;
    paint();
    if (t >= round.duration) {
      playing = false;
      play.textContent = 'Play';
      return;
    }
    raf = requestAnimationFrame(step);
  };
  const halt = () => {
    playing = false;
    play.textContent = 'Play';
    cancelAnimationFrame(raf);
  };
  stop = halt;
  $('replay-round').addEventListener('change', (e) => {
    halt();
    round = log.rounds[Number(e.target.value)];
    t = 0;
    list();
    paint();
  });
  play.addEventListener('click', () => {
    if (playing) return halt();
    if (t >= round.duration) t = 0;
    playing = true;
    play.textContent = 'Pause';
    last = performance.now();
    raf = requestAnimationFrame(step);
  });
  seek.addEventListener('input', () => {
    halt();
    t = (Number(seek.value) / 1000) * round.duration;
    paint();
  });
  events.addEventListener('click', (e) => {
    const button = e.target.closest('[data-event]');
    if (!button) return;
    halt();
    t = round.events[Number(button.dataset.event)].t;
    paint();
  });
  list();
  paint();
}
