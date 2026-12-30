import { distance, passable, point, route, walkable } from './spatial.js';

export const RALLY_SECONDS = 16;
const CONTACT_SECONDS = 2.5;

const districts = {
  blackridge: [
    'Mill yard',
    'Spillway',
    'Turbines',
    'Depot lane',
    'Intake',
    'Filters',
    'Stores',
    'Lower yard',
    'Pump house',
  ],
  sunfall: [
    'Gardens',
    'Old quarter',
    'East terrace',
    'Market lane',
    'Fountain',
    'Hotel',
    'West arcade',
    'Promenade',
    'Marina',
  ],
};

export function callout(map, p) {
  const room = map.ceilings?.find((c) => Math.abs(c.x - p.x) <= c.w / 2 && Math.abs(c.z - p.z) <= c.d / 2);
  if (room) return room.name || (map.id === 'sunfall' ? 'Market' : 'Tram depot');
  const col = Math.min(2, Math.floor((p.x * 3) / map.width));
  const row = Math.min(2, Math.floor((p.z * 3) / map.depth));
  return districts[map.id]?.[row * 3 + col] ?? map.name;
}

function available(match, a) {
  return (
    a.alive &&
    a.team === match.player.team &&
    a !== match.player &&
    a !== match.hostage?.leader &&
    a !== match.bomb?.carrier &&
    a !== match.bomb?.assignee
  );
}

function travelDistance(map, graph, a, p) {
  const path = route(map, graph, a, p);
  if (!path.length) return Infinity;
  let total = 0;
  for (const next of path) {
    total += distance(a, next);
    a = next;
  }
  return total;
}

// Transient team information only. Never keep a pointer to an observed enemy
// or let orders displace the current escort, carrier or assigned defuser.
export class Squad {
  rally = null;
  contact = null;
  radioDelay = 0;

  report(match, observer, target) {
    if (this.radioDelay || observer.team !== match.player.team) return;
    this.radioDelay = 4;
    this.contact = { ...point(target), ttl: CONTACT_SECONDS };
    match.events.push({ type: 'contact', agent: observer, position: point(this.contact) });
  }

  clear() {
    for (const a of this.rally?.responders ?? []) a.replan = a.patrolling = 0;
    this.rally = null;
  }

  place(match, p) {
    const { map, graph } = match;
    if (!match.player.alive || !['buy', 'live'].includes(match.phase) || !walkable(map, p)) return false;
    const responders = match.agents
      .filter((a) => available(match, a))
      .map((agent) => ({ agent, cost: travelDistance(map, graph, agent, p) }))
      .filter(({ cost }) => Number.isFinite(cost))
      .sort((a, b) => a.cost - b.cost)
      .slice(0, 2)
      .map(({ agent }) => agent);
    if (!responders.length) return false;
    this.clear();
    this.rally = { ...point(p), responders, ttl: RALLY_SECONDS };
    for (const a of responders) a.replan = 0;
    return true;
  }

  mark(match) {
    const p = match.player;
    // Cast against scenery alone. A ping must not detect an unseen actor.
    const hit = match.trace(p, p.yaw, p.pitch, true);
    const dx = Math.sin(p.yaw);
    const dz = -Math.cos(p.yaw);
    for (let d = Math.min(28, distance(p, hit)); d > 0.75; d -= 0.25) {
      const goal = { x: p.x + d * dx, z: p.z + d * dz };
      if (walkable(match.map, goal)) return this.place(match, goal);
    }
    return false;
  }

  step(match, dt) {
    this.radioDelay = Math.max(0, this.radioDelay - dt);
    if (this.contact && (this.contact.ttl -= dt) <= 0) this.contact = null;
    const order = this.rally;
    if (!order) return;
    if ((order.ttl -= dt) < 1e-8 || !match.player.alive) return this.clear();
    for (let i = order.responders.length - 1; i >= 0; i--) {
      if (!available(match, order.responders[i])) order.responders.splice(i, 1);
    }
    if (!order.responders.length) this.clear();
  }

  destination(a, map) {
    const order = this.rally;
    if (!order?.responders.includes(a)) return null;
    // Keep room to turn in doorways rather than stacking on a single pixel.
    if (distance(a, order) < 1.45 && passable(map, a, order)) return a;
    return order;
  }
}
