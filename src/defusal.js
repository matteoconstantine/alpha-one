import { distance, passable, point, route } from './spatial.js';

export const SITE_RADIUS = 2.4;
export const BOMB_SECONDS = 40;
export const PLANT_SECONDS = 3;
export const DEFUSE_SECONDS = 6;

// A single shared objective. Only attackers know the carrier, dropped position
// and planned site. A completed plant makes its position public to both teams.
export class Bomb {
  constructor(match) {
    this.map = match.map;
    this.team = match.attackers;
    this.carrier = match.agents[this.team * 5];
    // AI carriers choose an objective. A player can lead the squad to either
    // site, so split coverage until their route makes a preference clear.
    this.plan =
      this.carrier === match.player ? null : this.map.sites[Math.floor(match.rng() * this.map.sites.length)];
    this.position = null;
    this.site = null;
    this.user = null;
    this.assignee = null;
    this.progress = 0;
  }

  near(a, p, range) {
    return distance(a, p) <= range && passable(this.map, a, p);
  }

  get dropped() {
    return !this.carrier && !this.site;
  }

  interaction(a) {
    if (!a.alive) return null;
    if (a === this.carrier) return this.map.sites.find((p) => this.near(a, p, SITE_RADIUS));
    if (this.site && a.team !== this.team && this.near(a, this.position, 1.75)) return this.site;
    return null;
  }

  cancel(a) {
    if (this.user !== a) return;
    this.user = null;
    this.progress = 0;
    a.acting = false;
  }

  onElimination(a, events) {
    this.cancel(a);
    if (a !== this.carrier) return;
    this.position = point(a);
    this.carrier = null;
    this.assignee = null;
    events.push({ type: 'drop', agent: a });
  }

  assign(match) {
    if (this.carrier === match.player) {
      const [a, b] = this.map.sites;
      const difference = distance(match.player, a) - distance(match.player, b);
      // Hysteresis keeps the squad from oscillating near the middle lane.
      const preferred = difference > 4 ? b : difference < -4 ? a : null;
      if (preferred && preferred !== this.plan) {
        this.plan = preferred;
        for (const bot of match.agents) {
          if (bot.team === this.team) bot.patrolling = bot.replan = 0;
        }
      }
      return;
    }
    // Choose a replacement once per change of possession, using actual
    // paths through the map. A player can still take over with E.
    if (this.carrier || this.assignee?.alive) return;
    const team = this.site ? 1 - this.team : this.team;
    this.assignee = null;
    let quickest = Infinity;
    for (const a of match.agents) {
      if (a === match.player || !a.alive || a.team !== team) continue;
      const path = route(this.map, match.graph, a, this.position);
      if (!path.length) continue;
      let time = a.kit ? DEFUSE_SECONDS / 2 : DEFUSE_SECONDS;
      let previous = a;
      for (const p of path) {
        time += distance(previous, p) / 4;
        previous = p;
      }
      if (time < quickest) {
        quickest = time;
        this.assignee = a;
      }
    }
  }

  collect(a, events) {
    if (!this.dropped || a.team !== this.team || !this.near(a, this.position, 1.25)) return;
    this.carrier = a;
    this.assignee = this.position = null;
    this.plan = this.map.sites.reduce((p, q) => (distance(a, p) < distance(a, q) ? p : q));
    events.push({ type: 'pickup', agent: a });
  }

  use(match, a, dt) {
    const site = this.interaction(a);
    if (!site || (this.user && this.user !== a && a !== match.player)) {
      this.cancel(a);
      return false;
    }
    if (this.user && this.user !== a) this.cancel(this.user);
    this.user = a;
    a.acting = true;
    a.aim = a.moving = a.sprint = a.pendingShot = false;
    a.reload = 0;
    const seconds = this.site ? DEFUSE_SECONDS / (a.kit ? 2 : 1) : PLANT_SECONDS;
    this.progress += dt / seconds;
    if (this.progress < 1 - 1e-8) return true;

    this.cancel(a);
    a.money = Math.min(9000, a.money + 300);
    if (this.site) {
      a.defuses++;
      match.events.push({ type: 'defuse', agent: a });
      match.finish(a.team, 'Bomb defused');
    } else {
      a.plants++;
      this.position = point(a);
      this.carrier = null;
      this.site = site;
      this.assignee = null;
      match.timer = BOMB_SECONDS;
      for (const bot of match.agents) {
        bot.patrolling = bot.replan = 0;
      }
      match.events.push({ type: 'plant', agent: a, site });
    }
    return true;
  }

  // Assign the attacking squad a common destination. Until the plant,
  // defenders cover both sites; they never consult the attackers' private plan.
  destination(match, a, dt) {
    if (a === this.carrier) return this.plan;
    if (a === this.assignee && !this.user) return this.position;
    if ((a.patrolling -= dt) <= 0) {
      const sharedPlan = a.team === this.team ? this.plan : null;
      const center = this.site || sharedPlan || this.map.sites[a.id % 2];
      a.patrolling = 3 + match.rng() * 3;
      a.patrol = match.nearby(center, 2.5 + (a.id % 4));
    }
    return a.patrol;
  }
}
