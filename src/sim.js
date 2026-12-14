// World units are meters and seconds. The simulation has no browser, rendering,
// or wall-clock dependencies; the caller supplies the tick and random stream.
export const WEAPONS = {
  arc: {
    id: 'arc',
    name: 'Arc-9',
    price: 0,
    mag: 12,
    reserve: 48,
    reload: 1.45,
    interval: 0.25,
    damage: 25,
    spread: 0.006,
  },
  vektor: {
    id: 'vektor',
    name: 'Vektor',
    price: 1400,
    mag: 26,
    reserve: 104,
    reload: 1.85,
    interval: 0.1,
    damage: 19,
    spread: 0.012,
  },
  atlas: {
    id: 'atlas',
    name: 'Atlas',
    price: 2700,
    mag: 24,
    reserve: 96,
    reload: 2.1,
    interval: 0.14,
    damage: 32,
    spread: 0.007,
  },
};
export const ARMOR_PRICE = 600;
export const EXIT_RADIUS = 3;
const EYE = 1.6;
const RADIUS = 0.32;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const point = ({ x, z }) => ({ x, z });
const countdown = (value, dt) => (value - dt < 1e-8 ? 0 : value - dt);

// Intersect a parametrized 3D segment with a solid block. For navigation use
// dy=0, y=0 and expand the sides by the moving body's clearance.
function blockHit(p, y, dx, dy, dz, b, margin = 0) {
  const x = p.x - b.x,
    z = p.z - b.z;
  const w = b.w / 2 + margin,
    d = b.d / 2 + margin;
  let near = 0,
    far = 1;
  if (dx === 0) {
    if (Math.abs(x) > w) return Infinity;
  } else {
    const t = -x / dx,
      r = w / Math.abs(dx);
    near = Math.max(near, t - r);
    far = Math.min(far, t + r);
    if (near > far) return Infinity;
  }
  if (dz === 0) {
    if (Math.abs(z) > d) return Infinity;
  } else {
    const t = -z / dz,
      r = d / Math.abs(dz);
    near = Math.max(near, t - r);
    far = Math.min(far, t + r);
    if (near > far) return Infinity;
  }
  if (dy === 0) return y <= b.h ? near : Infinity;
  const bottom = -y / dy,
    top = (b.h - y) / dy;
  near = Math.max(near, Math.min(bottom, top));
  return near <= Math.min(far, Math.max(bottom, top)) ? near : Infinity;
}

function clear(map, a, b, margin = 0, y = 0) {
  for (const wall of map.blocks) {
    if (wall.h >= y && blockHit(a, y, b.x - a.x, 0, b.z - a.z, wall, margin) !== Infinity) return false;
  }
  return true;
}

function walkable(map, p) {
  return (
    p.x >= RADIUS &&
    p.z >= RADIUS &&
    p.x <= map.width - RADIUS &&
    p.z <= map.depth - RADIUS &&
    clear(map, p, p, RADIUS)
  );
}

function move(map, p, dx, dz) {
  // Resolve each axis separately so diagonal input slides along solid faces.
  const x = p.x,
    z = p.z;
  for (const axis of ['x', 'z']) {
    const other = axis === 'x' ? 'z' : 'x';
    const delta = axis === 'x' ? dx : dz;
    if (!delta) continue;
    const bound = axis === 'x' ? map.width : map.depth;
    let to = clamp(p[axis] + delta, RADIUS, bound - RADIUS);
    for (const block of map.blocks) {
      const w = block.w / 2 + RADIUS,
        d = block.d / 2 + RADIUS;
      if (Math.abs(p[other] - block[other]) >= (axis === 'x' ? d : w) - 1e-8) continue;
      const half = axis === 'x' ? w : d;
      if (delta > 0 && p[axis] <= block[axis] - half + 1e-8) to = Math.min(to, block[axis] - half);
      if (delta < 0 && p[axis] >= block[axis] + half - 1e-8) to = Math.max(to, block[axis] + half);
    }
    p[axis] = to;
  }
  p.moving = Math.hypot(x - p.x, z - p.z) > 0.0001;
}

// Reuse a visibility graph of obstacle corners for every round, including
// hostage travel. Each edge has clearance for a body, not just an eye ray.
const passable = (map, a, b) => clear(map, a, b, RADIUS - 1e-6);
function buildGraph(map) {
  const nodes = [];
  for (const b of map.blocks) {
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const p = {
          x: b.x + i * (b.w / 2 + RADIUS + 0.09),
          z: b.z + j * (b.d / 2 + RADIUS + 0.09),
          edges: [],
        };
        if (!walkable(map, p)) continue;
        for (let k = 0; k < nodes.length; k++) {
          const q = nodes[k];
          if (passable(map, p, q)) {
            const length = distance(p, q);
            p.edges.push([k, length]);
            q.edges.push([nodes.length, length]);
          }
        }
        nodes.push(p);
      }
  }
  return nodes;
}

// A* with virtual start/goal connections. Return plain waypoints so that no
// path retains a reference to a moving target's future position.
function route(map, nodes, start, goal) {
  if (passable(map, start, goal)) return [point(goal)];
  const n = nodes.length;
  const cost = new Float64Array(n).fill(Infinity);
  const rank = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    if (passable(map, start, nodes[i])) {
      cost[i] = distance(start, nodes[i]);
      rank[i] = cost[i] + distance(nodes[i], goal);
    }
  }
  while (true) {
    let best = Infinity,
      i = -1;
    for (let j = 0; j < n; j++)
      if (rank[j] < best) {
        best = rank[j];
        i = j;
      }
    if (i === -1) return [];
    if (passable(map, nodes[i], goal)) {
      const path = [point(goal)];
      for (; i !== -1; i = parent[i]) path.push(point(nodes[i]));
      return path.reverse();
    }
    rank[i] = Infinity;
    for (const [j, length] of nodes[i].edges) {
      if (cost[i] + length < cost[j]) {
        parent[j] = i;
        cost[j] = cost[i] + length;
        rank[j] = cost[j] + distance(nodes[j], goal);
      }
    }
  }
}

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
const names = ['You', 'Echo', 'Nova', 'Flint', 'Vale', 'Rook', 'Sable', 'Hex', 'Onyx', 'Dusk'];
const ROUND_SECONDS = 105;

function equip(a, id) {
  const { mag, reserve } = WEAPONS[id];
  Object.assign(a, { weapon: id, ammo: mag, reserve, reload: 0, cooldown: 0, recoil: 0 });
}

function purchase(a, id) {
  if (id === 'armor') {
    if (a.armor >= 100 || a.money < ARMOR_PRICE) return false;
    a.armor = 100;
    a.money -= ARMOR_PRICE;
  } else {
    if (!Object.hasOwn(WEAPONS, id) || id === a.weapon || a.money < WEAPONS[id].price) return false;
    a.money -= WEAPONS[id].price;
    equip(a, id);
  }
  return true;
}

function shop(a) {
  if (a.weapon !== 'atlas' && a.money >= WEAPONS.atlas.price) purchase(a, 'atlas');
  if (a.weapon === 'arc') purchase(a, 'vektor');
  if (a.armor < 60) purchase(a, 'armor');
}

// Hit a vertical cylinder, clipping by both its horizontal circle and height.
function bodyHit(p, dx, dy, dz, target, low, high, radius) {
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
    if (EYE < low || EYE > high) return Infinity;
  } else {
    const a = (low - EYE) / dy,
      b = (high - EYE) / dy;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : Infinity;
}

export class Match {
  constructor(map, difficultyIndex = 1, rng = Math.random) {
    this.map = map;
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
      skill:
        id < 5 ? DIFFICULTIES[difficultyIndex === 0 && id >= 3 ? 0 : 1] : DIFFICULTIES[difficultyIndex],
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
    this.hostage = {
      ...point(this.map.hostage),
      hp: 100,
      leader: null,
      moving: false,
      path: [],
      replan: 0,
    };
    for (const a of this.agents) {
      if (!a.alive) a.armor = 0;
      equip(a, a.alive ? a.weapon : 'arc');
      Object.assign(a, {
        ...(a.team ? this.map.enemySpawn : this.map.spawn)[a.id % 5],
        yaw: a.team ? Math.PI : 0,
        pitch: 0,
        alive: true,
        hp: 100,
        moving: false,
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
      a.moving = a.aim = false;
      a.flash = 0;
    }
    this.hostage.moving = false;
    this.events.push({ type: 'round', winner, reason });
  }

  beginReload(a) {
    if (a.reload || !a.reserve || a.ammo === WEAPONS[a.weapon].mag) return;
    a.reload = WEAPONS[a.weapon].reload;
    this.events.push({ type: 'reload', agent: a });
  }

  updateTimers(a, dt) {
    for (const key of ['cooldown', 'flash', 'footstep', 'report', 'reaction'])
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

  trace(a, yaw, pitch) {
    const { width, depth, blocks } = this.map;
    const range = Math.hypot(width, depth) * 2;
    const dx = range * Math.sin(yaw) * Math.cos(pitch),
      dy = range * Math.sin(pitch),
      dz = -range * Math.cos(yaw) * Math.cos(pitch);
    let t = Math.min(
      1,
      dy < 0 ? -EYE / dy : Infinity,
      dx > 0 ? (width - a.x) / dx : dx < 0 ? -a.x / dx : Infinity,
      dz > 0 ? (depth - a.z) / dz : dz < 0 ? -a.z / dz : Infinity,
    );
    for (const block of blocks) t = Math.min(t, blockHit(a, EYE, dx, dy, dz, block));
    let target = null,
      head = false;
    for (const b of [...this.agents, this.hostage]) {
      if (b === a || b.hp <= 0) continue;
      const body = bodyHit(a, dx, dy, dz, b, 0, 1.46, RADIUS);
      const top = bodyHit(a, dx, dy, dz, b, 1.46, 1.8, 0.21);
      if (Math.min(body, top) < t) {
        t = Math.min(body, top);
        target = b;
        head = top < body;
      }
    }
    return { target, head, x: a.x + dx * t, y: EYE + dy * t, z: a.z + dz * t };
  }

  fire(a) {
    if (a.cooldown || a.reload) return;
    if (!a.ammo) return this.beginReload(a);
    const bot = a !== this.player;
    const weapon = WEAPONS[a.weapon];
    if (bot) {
      const { target } = this.trace(a, a.yaw, a.pitch);
      if (!target || target.team === a.team || target === this.hostage) return;
    }
    const spread =
      weapon.spread * (a.aim ? 0.45 : 1) +
      (a.moving ? 0.009 : 0) +
      a.recoil +
      (bot ? a.skill.spread : 0);
    const yaw = a.yaw + (this.rng() * 2 - 1) * spread;
    const pitch = a.pitch + (this.rng() * 2 - 1) * spread + a.recoil * 0.65;
    const hit = this.trace(a, yaw, pitch);
    if (bot && hit.target === this.hostage) return;
    a.ammo--;
    a.cooldown = weapon.interval;
    a.flash = 0.065;
    a.recoil = Math.min(0.05, a.recoil + 0.009 * (bot ? a.skill.recoil : 1));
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
    b.alive = b.moving = b.aim = false;
    b.deaths++;
    if (this.hostage.leader === b) this.hostage.leader = null;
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
    return a.alive && h.hp > 0 && !h.leader && distance(a, h) <= 2.2 && passable(this.map, a, h);
  }

  recruit(a) {
    this.hostage.leader = a;
    this.hostage.replan = 0;
    this.events.push({ type: 'escort', agent: a });
  }

  control(dt, input) {
    const a = this.player;
    a.aim = !!input.aim;
    const forward = input.forward || 0,
      right = input.right || 0;
    const speed =
      ((input.walk ? 1.95 : a.aim ? 2.65 : 4.8) * dt) / Math.max(1, Math.hypot(forward, right));
    const sin = Math.sin(a.yaw),
      cos = Math.cos(a.yaw);
    move(this.map, a, (forward * sin + right * cos) * speed, (-forward * cos + right * sin) * speed);
    if (a.moving && !input.walk && !a.footstep) {
      this.noise(a, 0.42);
      a.footstep = 0.36;
    }
    if (input.use && this.canRescue) this.recruit(a);
    if (input.reload) this.beginReload(a);
    if (input.fire) this.fire(a);
  }

  // A noise or teammate report is a short-lived position, never a target
  // handle. Only an independent visual check allows acquisition and firing.
  noise(source, volume) {
    for (const a of this.agents) {
      if (!a.alive || a.team === source.team || a === this.player || a.target) continue;
      const range = a.skill.hearing * volume;
      if (distance(a, source) > range) continue;
      if (!clear(this.map, a, source, 0, EYE) && distance(a, source) > range * 0.55) continue;
      a.memory = { ...point(source), ttl: 2 };
    }
  }

  visible(a, b) {
    return (
      b.alive &&
      distance(a, b) <= a.skill.vision &&
      Math.abs(angle(bearing(a, b) - a.yaw)) <= a.skill.fov &&
      clear(this.map, a, b, 0, EYE)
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
      if (a.target) a.reaction = a.skill.reaction * (0.9 + this.rng() * 0.3);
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
    const { hostage: h, map } = this;
    if (h.leader === a) return map.exit;
    // One squadmate commits to the objective, even when new reports arrive.
    // Give the player first opportunity and automatically replace a lost escort.
    if (!a.team && !h.leader && (!this.player.alive || this.timer < ROUND_SECONDS - 13)) {
      const leader = this.agents.find((b) => b !== this.player && !b.team && b.alive);
      if (a === leader) {
        if (this.canLead(a)) {
          this.recruit(a);
          return map.exit;
        }
        return h;
      }
    }
    if (a.memory?.via) {
      if (distance(a, a.memory.via) > 0.6) return a.memory.via;
      delete a.memory.via;
    }
    if (a.memory && distance(a, a.memory) > 0.6) return a.memory;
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
      if (clear(this.map, node, a.memory, 0, EYE)) continue;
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
    a.aim = !!b;
    let look;
    if (!a.reload) a.shelter = null;
    if (this.hostage.leader === a) {
      this.navigate(a, this.map.exit, dt, 3.5, 0.4, a.skill.replan);
      look = b || a.path[0] || this.map.exit;
      a.pitch = 0;
    } else if (a.shelter) {
      this.navigate(a, a.shelter, dt, 3.4, 0.15, 0.3);
      look = a.memory || a.shelter;
    } else if (b) {
      look = b;
      // Move off a blocked line, and avoid stacking at doorways.
      const side = Math.sin(2 * this.timer + a.id) > 0 ? 1 : -1;
      const stride = side * dt * (a.reaction ? 1.2 : 0.6);
      move(this.map, a, Math.cos(a.yaw) * stride, Math.sin(a.yaw) * stride);
      const pitch = -Math.atan2(0.38, distance(a, b));
      a.pitch = this.trace(a, bearing(a, b), pitch).target === b ? pitch : 0;
    } else {
      const goal = this.destination(a, dt);
      this.navigate(a, goal, dt, 3.1, 0.48, a.skill.replan);
      look = a.memory || a.path[0] || (a.team ? this.map.exit : this.map.hostage);
      a.pitch = 0;
    }
    const turn = 4.5 * dt;
    const delta = angle(bearing(a, look) - a.yaw);
    a.yaw += clamp(delta, -turn, turn);
    if (a.moving && !a.footstep) {
      this.noise(a, 0.42);
      a.footstep = 0.4;
    }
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
    if (!this.timer) return this.finish(1, 'Time expired');
    const h = this.hostage;
    for (const a of this.agents) {
      if (!a.alive) continue;
      this.updateTimers(a, dt);
      if (a === this.player) this.control(dt, input);
      else this.bot(a, dt);
      if (!h.hp) return this.finish(a.team === 0 ? 1 : 0, 'Hostage killed');
      if (!this.agents.some((b) => b.team !== a.team && b.alive))
        return this.finish(a.team, 'Team eliminated');
    }
    h.moving = false;
    if (h.leader) {
      this.navigate(h, h.leader, dt, 4.35, 1.05, 0.16);
      if (distance(h, this.map.exit) <= EXIT_RADIUS && passable(this.map, h, this.map.exit)) {
        this.finish(0, 'Hostage rescued');
      }
    }
  }
}
