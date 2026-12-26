// Fixed 60 Hz rules, independent of the browser and rendering.
import {
  RADIUS,
  angle,
  bearing,
  blockHit,
  buildGraph,
  clamp,
  distance,
  eyeHeight,
  move,
  passable,
  point,
  route,
  sight,
  walkable,
} from './spatial.js';
import { WEAPONS, purchase, restock, shop, switchSlot } from './equipment.js';
import { Bomb } from './defusal.js';
import { Squad } from './squad.js';
export { WEAPONS, ARMOR_PRICE } from './equipment.js';
export { SITE_RADIUS } from './defusal.js';

export const MODES = { rescue: 'Hostage Rescue', defusal: 'Bomb Defusal' };
export const TEAMS = ['Allies', 'Hostiles'];
export const EXIT_RADIUS = 3;
export const MOVE_SPEED = 4.8;
export const SPRINT_SPEED = 6.65;
const countdown = (value, dt) => (value - dt < 1e-8 ? 0 : value - dt);

// Ranges, horizontal field of view (half angle), seconds, and angular noise.
export const DIFFICULTIES = [
  {
    name: 'Recruit',
    vision: 22,
    fov: 0.95,
    hearing: 14,
    reaction: 0.72,
    spread: 0.046,
    recoil: 1.5,
    cooperation: 0,
    replan: 1.2,
  },
  {
    name: 'Pro',
    vision: 30,
    fov: 1.18,
    hearing: 22,
    reaction: 0.45,
    spread: 0.026,
    recoil: 1,
    cooperation: 12,
    replan: 0.65,
  },
  {
    name: 'Specialist',
    vision: 38,
    fov: 1.35,
    hearing: 30,
    reaction: 0.28,
    spread: 0.016,
    recoil: 0.58,
    cooperation: 27,
    replan: 0.32,
  },
];
const names = ['You', 'Reyes', 'Grant', 'Walker', 'Chen', 'Keller', 'Voss', 'Rossi', 'Silva', 'Pace'];
const ROUND_SECONDS = 105;

export function dispersion(a) {
  const base = WEAPONS[a.weapon].spread * (a.aim ? 0.45 : 1) + (a.moving ? 0.009 : 0);
  return (base + a.recoil) * (1 - 0.34 * a.crouch);
}

// Hit a vertical cylinder, clipping by both its horizontal circle and height.
function bodyHit(p, y, dx, dy, dz, target, low, high, radius) {
  const x = target.x - p.x,
    z = target.z - p.z;
  const size = dx * dx + dz * dz;
  const along = x * dx + z * dz,
    cross = x * dz - z * dx;
  const disc = size * radius * radius - cross * cross;
  if (disc < 0) return Infinity;
  const span = Math.sqrt(disc);
  let near = Math.max(0, (along - span) / size),
    far = (along + span) / size;
  if (dy === 0) {
    if (y < low || y > high) return Infinity;
  } else {
    const a = (low - y) / dy,
      b = (high - y) / dy;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : Infinity;
}

export class Match {
  constructor(map, difficultyIndex = 1, rng = Math.random, { mode = 'rescue', role = 'defend' } = {}) {
    this.map = map;
    this.mode = mode;
    this.role = mode === 'rescue' ? 'rescue' : role;
    this.attackers = this.role === 'defend' ? 1 : 0;
    this.difficulty = difficultyIndex;
    this.rng = rng;
    this.graph = buildGraph(map);
    this.score = [0, 0];
    this.round = 0;
    this.events = [];
    this.agents = names.map((name, id) => ({
      id,
      team: id < 5 ? 0 : 1,
      name,
      money: 2000,
      kills: 0,
      deaths: 0,
      assists: 0,
      rescues: 0,
      plants: 0,
      defuses: 0,
      skill: id < 5 ? DIFFICULTIES[difficultyIndex === 0 && id >= 3 ? 0 : 1] : DIFFICULTIES[difficultyIndex],
    }));
    this.player = this.agents[0];
    this.startRound();
  }

  startRound() {
    this.phase = 'buy';
    this.timer = 20;
    this.round++;
    this.winner = null;
    this.reason = '';
    this.view = this.player;
    this.squad = new Squad();
    this.bomb = this.mode === 'defusal' ? new Bomb(this) : null;
    this.hostage = this.bomb
      ? null
      : {
          ...point(this.map.hostage),
          hp: 100,
          leader: null,
          moving: false,
          path: [],
          replan: 0,
        };
    this.bodies = this.hostage ? [...this.agents, this.hostage] : this.agents;
    for (const a of this.agents) {
      const attacking = a.team === this.attackers;
      restock(a, !!this.bomb && !attacking);
      Object.assign(a, {
        ...(attacking ? this.map.spawn : this.map.enemySpawn)[a.id % 5],
        yaw: attacking ? 0 : Math.PI,
        pitch: 0,
        alive: true,
        hp: 100,
        moving: false,
        crouch: 0,
        sprint: false,
        pendingShot: false,
        acting: false,
        aim: false,
        flash: 0,
        attackers: new Set(),
        path: [],
        replan: 0,
        target: null,
        memory: null,
        shelter: null,
        reaction: 0,
        scan: a.id * 0.012,
        report: 0,
        patrolling: 0,
        patrol: null,
        footstep: 0,
        burst: 0,
      });
      if (a !== this.player) shop(a);
    }
  }

  buy(id) {
    return this.phase === 'buy' && purchase(this.player, id);
  }

  skipBuy() {
    if (this.phase !== 'buy') return;
    this.phase = 'live';
    this.timer = ROUND_SECONDS;
  }

  spectate(delta = 1) {
    if (this.player.alive) return;
    for (let i = 1; i <= 5; i++) {
      const a = this.agents[(this.view.id + Math.sign(delta) * i + 5) % 5];
      if (a.alive) {
        this.view = a;
        return;
      }
    }
    this.view = this.player;
  }

  finish(winner, reason) {
    this.winner = winner;
    this.reason = reason;
    this.score[winner]++;
    this.phase = this.score[winner] === 4 ? 'over' : 'result';
    this.timer = this.phase === 'over' ? 0 : 5;
    for (const a of this.agents) {
      a.money = Math.min(9000, a.money + (a.team === winner ? 2800 : 1900));
      a.moving = a.aim = a.sprint = a.acting = false;
      a.flash = 0;
    }
    if (this.hostage) this.hostage.moving = false;
    if (this.bomb?.user) this.bomb.cancel(this.bomb.user);
    this.events.push({ type: 'round', winner, reason });
  }

  beginReload(a) {
    if (a.reload || !a.reserve || a.ammo === WEAPONS[a.weapon].mag) return;
    a.reload = WEAPONS[a.weapon].reload;
    this.events.push({ type: 'reload', agent: a });
  }

  updateTimers(a, dt) {
    for (const key of ['cooldown', 'flash', 'footstep', 'report', 'reaction', 'ready'])
      a[key] = countdown(a[key], dt);
    a.recoil = Math.max(0, a.recoil - dt * 0.044);
    if (a.reload > 0) {
      a.reload = countdown(a.reload, dt);
      if (!a.reload) {
        const count = Math.min(WEAPONS[a.weapon].mag - a.ammo, a.reserve);
        a.reserve -= count;
        a.ammo += count;
        a.burst = 0;
      }
    }
  }

  trace(a, yaw, pitch, sceneryOnly = false) {
    const { width, depth, blocks } = this.map;
    const y = eyeHeight(a);
    const range = Math.hypot(width, depth) * 2;
    const dx = range * Math.sin(yaw) * Math.cos(pitch),
      dy = range * Math.sin(pitch),
      dz = -range * Math.cos(yaw) * Math.cos(pitch);
    let t = Math.min(
      1,
      dy < 0 ? -y / dy : Infinity,
      dx > 0 ? (width - a.x) / dx : dx < 0 ? -a.x / dx : Infinity,
      dz > 0 ? (depth - a.z) / dz : dz < 0 ? -a.z / dz : Infinity,
    );
    let wall = null;
    for (const block of blocks) {
      const hit = blockHit(a, y, dx, dy, dz, block);
      if (hit < t) {
        t = hit;
        wall = block;
      }
    }
    let roof = null;
    if (dy > 0 && this.map.ceilings) {
      for (const cover of this.map.ceilings) {
        const at = (cover.y - y) / dy;
        if (
          at < t &&
          at >= 0 &&
          Math.abs(a.x + at * dx - cover.x) <= cover.w / 2 &&
          Math.abs(a.z + at * dz - cover.z) <= cover.d / 2
        ) {
          t = at;
          roof = cover;
          wall = null;
        }
      }
    }
    let target = null,
      head = false;
    if (!sceneryOnly) {
      for (const b of this.bodies) {
        if (b === a || b.hp <= 0) continue;
        const eye = eyeHeight(b);
        const body = bodyHit(a, y, dx, dy, dz, b, 0, eye - 0.14, RADIUS);
        const top = bodyHit(a, y, dx, dy, dz, b, eye - 0.14, eye + 0.2, 0.21);
        if (Math.min(body, top) < t) {
          t = Math.min(body, top);
          target = b;
          head = top < body;
        }
      }
    }
    const x = a.x + dx * t,
      hy = y + dy * t,
      z = a.z + dz * t;
    let surface = null,
      nx = 0,
      ny = 0,
      nz = 0;
    if (!target) {
      if (roof) {
        surface = 'stone';
        ny = -1;
      } else if (wall) {
        surface = ['crate', 'counter', 'kiosk', 'stall', 'garden'].includes(wall.kind) ? 'wood' : 'stone';
        if (['tank', 'generator', 'baffle'].includes(wall.kind)) surface = 'metal';
        const lx = x - wall.x,
          lz = z - wall.z;
        if (hy >= wall.h - 0.05) ny = 1;
        else if (Math.abs(Math.abs(lx) - wall.w / 2) <= Math.abs(Math.abs(lz) - wall.d / 2))
          nx = Math.sign(lx) || 1;
        else nz = Math.sign(lz) || 1;
      } else if (hy <= 0.04 && dy < 0) {
        const fountain = this.map.blocks.find((b) => b.kind === 'fountain');
        surface =
          fountain && Math.hypot(x - fountain.x, z - fountain.z) < fountain.w * 0.55 ? 'water' : 'stone';
        ny = 1;
      } else if (hy < 8 && (x <= 0.03 || x >= width - 0.03 || z <= 0.03 || z >= depth - 0.03)) {
        surface = 'stone';
        nx = x <= 0.03 ? 1 : x >= width - 0.03 ? -1 : 0;
        nz = z <= 0.03 ? 1 : z >= depth - 0.03 ? -1 : 0;
      }
    }
    return { target, head, x, y: hy, z, surface, nx, ny, nz };
  }

  fire(a) {
    if (a.cooldown || a.reload || a.sprint || a.ready || a.acting) return;
    if (!a.ammo) return this.beginReload(a);
    const bot = a !== this.player;
    const weapon = WEAPONS[a.weapon];
    if (bot) {
      const { target } = this.trace(a, a.yaw, a.pitch);
      if (!target || target.team === a.team || target === this.hostage) return;
    }
    const spread = dispersion(a) + (bot ? a.skill.spread : 0);
    const yaw = a.yaw + (this.rng() * 2 - 1) * spread;
    const pitch = a.pitch + (this.rng() * 2 - 1) * spread + a.recoil * 0.65;
    const hit = this.trace(a, yaw, pitch);
    if (bot && this.hostage && hit.target === this.hostage) return;
    a.ammo--;
    a.cooldown = weapon.interval;
    a.flash = 0.065;
    a.recoil = Math.min(0.05, a.recoil + weapon.kick * (bot ? a.skill.recoil : 1));
    if (bot && ++a.burst >= 4) {
      a.burst = 0;
      a.cooldown += 0.25 + a.skill.reaction * 0.5;
    }
    this.events.push({ type: 'shot', agent: a, ...hit });
    this.noise(a, 1);
    if (hit.target) this.damage(a, hit.target, hit.head);
  }

  damage(a, b, head) {
    let damage = Math.round(WEAPONS[a.weapon].damage * (head ? 1.8 : 1));
    const civilian = b === this.hostage;
    if (!civilian) {
      const absorbed = Math.min(b.armor, Math.round(damage * 0.4));
      b.armor -= absorbed;
      damage -= absorbed;
      if (b.team !== a.team) b.attackers.add(a);
    }
    damage = Math.min(damage, b.hp);
    b.hp -= damage;
    this.events.push({ type: 'hit', agent: a, target: b, damage, head });
    if (b.hp) return;
    if (civilian) {
      a.money = Math.max(0, a.money - 1000);
      return;
    }
    b.alive = b.moving = b.aim = b.sprint = false;
    b.deaths++;
    if (this.hostage?.leader === b) this.hostage.leader = null;
    this.bomb?.onElimination(b, this.events);
    if (a.team === b.team) {
      a.money = Math.max(0, a.money - 600);
    } else {
      a.kills++;
      a.money = Math.min(9000, a.money + 300);
      for (const helper of b.attackers) if (helper !== a) helper.assists++;
    }
    if (this.view === b) this.spectate();
    this.events.push({ type: 'kill', agent: a, target: b, weapon: a.weapon, head });
  }

  get canRescue() {
    return this.phase === 'live' && this.canLead(this.player);
  }

  canLead(a) {
    const h = this.hostage;
    return !!h && a.alive && h.hp > 0 && !h.leader && distance(a, h) <= 2.2 && passable(this.map, a, h);
  }

  recruit(a) {
    this.hostage.leader = a;
    this.hostage.replan = 0;
    this.events.push({ type: 'escort', agent: a });
  }

  control(dt, input) {
    const a = this.player;
    const forward = input.forward || 0,
      right = input.right || 0;
    if (input.mark) this.events.push({ type: 'order', accepted: this.squad.mark(this) });
    a.crouch = clamp(a.crouch + (input.crouch ? 1 : -1) * dt * 6, 0, 1);
    if (this.bomb) {
      if (
        input.use &&
        !forward &&
        !right &&
        !input.fire &&
        !input.reload &&
        !input.slot &&
        this.bomb.use(this, a, dt)
      )
        return;
      this.bomb.cancel(a);
    }
    if (input.slot) switchSlot(a, input.slot);
    if (input.reload) this.beginReload(a);
    // Buffer taps during the short raise from sprint, not during a reload.
    if (input.fire && a.ready && !a.reload) a.pendingShot = true;
    const sprint =
      input.sprint &&
      !a.crouch &&
      !input.aim &&
      !input.fire &&
      !a.pendingShot &&
      !a.cooldown &&
      !a.reload &&
      (!a.ready || a.sprint);
    const pace = a.crouch ? 2.25 : sprint ? SPRINT_SPEED : input.aim ? 2.65 : MOVE_SPEED;
    const speed = (pace * dt) / Math.max(1, Math.hypot(forward, right));
    const sin = Math.sin(a.yaw),
      cos = Math.cos(a.yaw);
    move(this.map, a, (forward * sin + right * cos) * speed, (-forward * cos + right * sin) * speed);
    a.sprint = !!sprint && a.moving;
    if (a.sprint) a.ready = 0.18;
    a.aim = !!input.aim && !a.reload && !a.ready;
    if (a.moving && !a.footstep) {
      this.noise(a, a.sprint ? 0.72 : 0.42);
      a.footstep = a.sprint ? 0.27 : a.crouch ? 0.48 : 0.36;
    }
    if (input.use && this.canRescue) this.recruit(a);
    if (!a.ready && (input.fire || a.pendingShot)) {
      a.pendingShot = false;
      this.fire(a);
    }
  }

  // A noise or teammate report is a short-lived position, never a target
  // handle. Only an independent visual check allows acquisition and firing.
  noise(source, volume) {
    for (const a of this.agents) {
      if (!a.alive || a.team === source.team || a === this.player || a.target) continue;
      const range = a.skill.hearing * volume;
      if (distance(a, source) > range) continue;
      if (!sight(this.map, a, source) && distance(a, source) > range * 0.55) continue;
      a.memory = { ...point(source), ttl: 2 };
    }
  }

  visible(a, b) {
    return (
      b.alive &&
      distance(a, b) <= a.skill.vision &&
      Math.abs(angle(bearing(a, b) - a.yaw)) <= a.skill.fov &&
      sight(this.map, a, b)
    );
  }

  perceive(a, dt) {
    if (a.memory && (a.memory.ttl -= dt) <= 0) a.memory = null;
    if (a.target && !this.visible(a, a.target)) a.target = null;
    a.scan -= dt;
    if (!a.target && a.scan <= 0) {
      a.scan = 0.12;
      for (const b of this.agents) {
        if (b.team === a.team || !this.visible(a, b)) continue;
        if (!a.target || distance(a, b) < distance(a, a.target)) a.target = b;
      }
      if (a.target) {
        a.reaction = a.skill.reaction * (0.9 + this.rng() * 0.3);
        this.squad.report(this, a, a.target);
      }
    }
    if (!a.target) return;
    a.memory = { ...point(a.target), ttl: 3 };
    if (!a.report) {
      a.report = 1;
      for (const ally of this.agents) {
        if (
          ally !== this.player &&
          ally !== a &&
          ally.alive &&
          ally.team === a.team &&
          !ally.target &&
          distance(a, ally) < a.skill.cooperation
        ) {
          ally.memory = { ...a.memory };
          // Only some responders take the direct route. The others approach
          // from an offset based on the report, never a live enemy position.
          if (ally.id % 2 && a.skill.cooperation > 20) {
            const flank = bearing(a, a.memory);
            const offset = ally.id % 4 === 1 ? -5 : 5;
            const spot = {
              x: a.memory.x + Math.cos(flank) * offset,
              z: a.memory.z + Math.sin(flank) * offset,
            };
            if (walkable(this.map, spot)) ally.memory.via = spot;
          }
        }
      }
    }
  }

  nearby(center, radius) {
    for (let i = 0; i < 12; i++) {
      const theta = this.rng() * 2 * Math.PI;
      const p = { x: center.x + Math.cos(theta) * radius, z: center.z + Math.sin(theta) * radius };
      if (walkable(this.map, p)) return p;
    }
    return point(center);
  }

  destination(a, dt) {
    const { hostage: h, map, bomb } = this;
    if (h?.leader === a) return map.exit;
    if (bomb && (a === bomb.carrier || a === bomb.assignee)) return bomb.destination(this, a, dt);
    // One squadmate commits to the objective, even when new reports arrive.
    // Give the player first opportunity and automatically replace a lost escort.
    if (h && !a.team && !h.leader && (!this.player.alive || this.timer < ROUND_SECONDS - 13)) {
      const leader = this.agents.find((b) => b !== this.player && !b.team && b.alive);
      if (a === leader) {
        if (this.canLead(a)) {
          this.recruit(a);
          return map.exit;
        }
        return h;
      }
    }
    const order = this.squad.destination(a, map);
    if (order) return order;
    if (a.memory?.via) {
      if (distance(a, a.memory.via) > 0.6) return a.memory.via;
      delete a.memory.via;
    }
    if (a.memory && distance(a, a.memory) > 0.6) return a.memory;
    if (bomb) return bomb.destination(this, a, dt);
    // The escort alarm exposes the objective state, not the player's position.
    if (h.leader && a.team) return map.exit;
    if ((a.patrolling -= dt) <= 0) {
      a.patrolling = 5 + this.rng() * 3;
      if (a.team) {
        a.patrol = this.nearby(map.enemySpawn[a.id % 5], 5 + (a.id % 3));
      } else if (this.timer > ROUND_SECONDS - 5) {
        // Spread the opening advance across the map rather than funneling
        // the entire squad through a single shortest path.
        const lane = { x: (map.width * a.id) / 5, z: map.depth * 0.52 };
        a.patrol = this.nearby(lane, 4);
        if (!walkable(map, a.patrol)) a.patrol = point(h);
      } else {
        const center = h.leader || h;
        a.patrol = this.nearby(center, 3 + a.id);
      }
    }
    return a.patrol;
  }

  navigate(a, goal, dt, speed, stop, refresh) {
    a.moving = false;
    a.replan -= dt;
    if (distance(a, goal) <= stop && passable(this.map, a, goal)) {
      a.path = [];
      return;
    }
    if (a.replan <= 0 || !a.path.length || distance(a.path.at(-1), goal) > 2) {
      a.path = route(this.map, this.graph, a, goal);
      a.replan = refresh;
    }
    if (!a.path.length) return;
    if (a.path.length > 1 && passable(this.map, a, a.path[1])) a.path.shift();
    const next = a.path[0];
    const step = Math.min(1, (speed * dt) / Math.max(0.0001, distance(a, next)));
    move(this.map, a, (next.x - a.x) * step, (next.z - a.z) * step);
    if (distance(a, next) < 0.001) a.path.shift();
  }

  findShelter(a) {
    // Search the nearby graph once, when a reload begins. A remembered
    // observation is enough to choose a sheltered corner, not to fire.
    let best = a.skill.cooperation > 20 ? 7 : 4;
    for (const node of this.graph) {
      const gap = distance(node, a);
      if (gap >= best || !passable(this.map, a, node)) continue;
      if (sight(this.map, node, a.memory)) continue;
      best = gap;
      a.shelter = point(node);
    }
  }

  bot(a, dt) {
    // Yield to nearby actors without blocking the player in a narrow passage.
    for (const other of this.agents) {
      if (other === a || !other.alive) continue;
      const gap = distance(a, other);
      if (gap >= RADIUS * 2) continue;
      const push = Math.min(4 * dt, RADIUS * 2 - gap);
      const away = bearing(other, a);
      move(this.map, a, Math.sin(away) * push, -Math.cos(away) * push);
    }
    this.perceive(a, dt);
    const b = a.target;
    const assigned = this.bomb && (a === this.bomb.carrier || a === this.bomb.assignee);
    if (assigned && this.bomb.use(this, a, dt)) return;
    a.aim = !!b;
    const running = a.sprint;
    a.sprint = false;
    a.pitch = 0;
    let look;
    if (!a.reload) a.shelter = null;
    // A braced shooter still needs a real view from the lower stance. Keep
    // the other half of each fire team mobile so they can clear a teammate.
    const brace =
      b &&
      !assigned &&
      !a.shelter &&
      this.hostage?.leader !== a &&
      a.skill.cooperation &&
      a.id % 2 === 0 &&
      !a.reaction &&
      distance(a, b) > 7 &&
      sight(this.map, { ...point(a), crouch: 1 }, b) &&
      this.trace(a, bearing(a, b), Math.atan2(eyeHeight(b) - eyeHeight(a), distance(a, b))).target === b;
    const duck = brace || (a.shelter && distance(a, a.shelter) < 0.7);
    a.crouch = clamp(a.crouch + (duck ? 1 : -1) * dt * 6, 0, 1);
    if (assigned) {
      const goal = this.destination(a, dt);
      const hurry = !b && !a.reload && !a.crouch && !a.cooldown && distance(a, goal) > 7;
      this.navigate(a, goal, dt, hurry ? SPRINT_SPEED : b ? 2.55 : 4, 0.4, a.skill.replan);
      a.sprint = hurry && a.moving;
      look = b || a.path[0] || goal;
    } else if (this.hostage?.leader === a) {
      this.navigate(a, this.map.exit, dt, 3.5, 0.4, a.skill.replan);
      look = b || a.path[0] || this.map.exit;
    } else if (a.shelter) {
      this.navigate(a, a.shelter, dt, 3.4, 0.15, 0.3);
      look = a.memory || a.shelter;
    } else if (b) {
      look = b;
      // Move off a blocked line, and avoid stacking at doorways.
      const side = Math.sin(2 * this.timer + a.id) > 0 ? 1 : -1;
      const stride = brace ? 0 : side * dt * (a.reaction ? 1.2 : 0.6);
      move(this.map, a, Math.cos(a.yaw) * stride, Math.sin(a.yaw) * stride);
    } else {
      const goal = this.destination(a, dt);
      const hurry =
        goal === this.squad.rally && !a.reload && !a.crouch && !a.cooldown && distance(a, goal) > 6;
      this.navigate(a, goal, dt, hurry ? SPRINT_SPEED : 3.1, 0.48, a.skill.replan);
      a.sprint = hurry && a.moving;
      const attacking = a.team === this.attackers;
      const approach = this.bomb
        ? (attacking ? this.map.enemySpawn : this.map.spawn)[a.id % 5]
        : attacking
          ? this.map.hostage
          : this.map.exit;
      look = a.memory || a.path[0] || approach;
    }
    if (running && !a.sprint) a.ready = 0.18;
    if (b) {
      const height = eyeHeight(b) - eyeHeight(a);
      const gap = distance(a, b);
      const pitch = Math.atan2(height - 0.38, gap);
      a.pitch = this.trace(a, bearing(a, b), pitch).target === b ? pitch : Math.atan2(height, gap);
    }
    const turn = 4.5 * dt;
    const delta = angle(bearing(a, look) - a.yaw);
    a.yaw += clamp(delta, -turn, turn);
    if (a.moving && !a.footstep) {
      this.noise(a, a.sprint ? 0.72 : 0.42);
      a.footstep = a.sprint ? 0.27 : 0.4;
    }
    if (!a.ammo && !a.reserve && a.backup?.ammo) switchSlot(a, a.weapon === 'pistol' ? 1 : 2);
    if (!a.reload && (!a.ammo || (!b && a.ammo < WEAPONS[a.weapon].mag / 2))) {
      this.beginReload(a);
      if (a.reload && a.memory && a.skill.cooperation) this.findShelter(a);
    }
    if (b && !a.reaction && Math.abs(delta) <= turn) this.fire(a);
  }

  step(dt, input = {}) {
    this.events.length = 0;
    if (this.phase === 'over' || dt <= 0) return;
    this.timer = countdown(this.timer, dt);
    if (this.phase === 'result') {
      if (!this.timer) this.startRound();
      return;
    }
    if (this.player.alive) {
      this.player.yaw = input.yaw ?? this.player.yaw;
      this.player.pitch = clamp(input.pitch ?? this.player.pitch, -1.54, 1.54);
    }
    if (this.phase === 'buy') {
      if (!this.timer) this.skipBuy();
      return;
    }
    if (!this.timer) {
      if (this.bomb?.site) return this.finish(this.attackers, 'Bomb detonated');
      return this.finish(1 - this.attackers, 'Time expired');
    }
    const h = this.hostage;
    this.bomb?.assign(this);
    this.squad.step(this, dt);
    for (const a of this.agents) {
      if (!a.alive) continue;
      this.updateTimers(a, dt);
      this.bomb?.collect(a, this.events);
      if (a === this.player) this.control(dt, input);
      else this.bot(a, dt);
      if (this.phase !== 'live') return;
      if (h && !h.hp) return this.finish(1 - a.team, 'Hostage killed');
      // Once planted, eliminating the attackers does not stop the clock.
      if (
        (!this.bomb?.site || a.team === this.attackers) &&
        !this.agents.some((b) => b.team !== a.team && b.alive)
      )
        return this.finish(a.team, 'Team eliminated');
    }
    if (!h) return;
    h.moving = false;
    if (h.leader) {
      this.navigate(h, h.leader, dt, 4.35, 1.05, 0.16);
      if (distance(h, this.map.exit) <= EXIT_RADIUS && passable(this.map, h, this.map.exit)) {
        h.leader.rescues++;
        this.finish(0, 'Hostage rescued');
      }
    }
  }
}
