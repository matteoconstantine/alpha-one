import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/sim.js';
import { BOMB_SECONDS, PLANT_SECONDS, DEFUSE_SECONDS } from '../src/defusal.js';
import { KIT_PRICE } from '../src/equipment.js';
import { point } from '../src/spatial.js';

const dt = 1 / 60;
const line = (z) => [25, 20, 30, 40, 45].map((x) => ({ x, z }));
function fixture(role) {
  const map = {
    width: 70,
    depth: 80,
    blocks: [],
    spawn: line(64),
    enemySpawn: line(10),
    sites: [
      { id: 'A', x: 25, z: 20 },
      { id: 'B', x: 45, z: 20 },
    ],
    hostage: { x: 32, z: 6 },
    exit: { x: 25, z: 68 },
  };
  const m = new Match(map, 1, () => 0.2, { mode: 'defusal', role });
  // Isolate the player and clock in the exact-timing tests.
  m.bot = () => {};
  return m;
}

function hold(m, frames) {
  for (let i = 0; i < frames; i++) m.step(dt, { use: true });
}

test('only Allies adapt to the player’s site choice and keep it through the middle lane', () => {
  const m = fixture('attack');
  const { player, bomb } = m;
  const [a, b] = m.map.sites;
  const [, first, second, , , defender] = m.agents;
  m.nearby = (site) => site;
  m.skipBuy();
  player.x = 35;
  m.step(dt);
  assert.equal(m.destination(first, dt), b);
  assert.equal(m.destination(second, dt), a);
  assert.equal(m.destination(defender, dt), b);
  const remaining = defender.patrolling;
  Object.assign(player, point(a));
  m.step(dt);
  assert.equal(m.destination(first, dt), a);
  assert.equal(defender.patrolling, remaining);
  assert.equal(m.destination(defender, dt), b);
  player.x = 36;
  m.step(dt);
  assert.equal(bomb.plan, a);
  Object.assign(player, point(b));
  m.step(dt);
  assert.equal(m.destination(second, dt), b);
});

test('attacking player can commit at either site, but not through a barrier or after interrupted input', () => {
  const m = fixture('attack');
  assert.equal(m.attackers, 0);
  assert.equal(m.hostage, null);
  assert.equal(m.bomb.carrier, m.player);
  assert.equal(m.buy('kit'), false);
  assert.equal(m.canRescue, false);
  m.skipBuy();
  const site = m.map.sites[1];
  m.map.blocks.push({ x: site.x, z: 21, w: 4, d: 0.3, h: 1 });
  Object.assign(m.player, { x: site.x, z: 22 });
  hold(m, 10);
  assert.equal(m.bomb.user, null);
  Object.assign(m.player, point(site));
  for (const input of [{}, { use: true, right: 1 }, { use: true, fire: true }]) {
    hold(m, 30);
    assert.equal(m.bomb.user, m.player);
    m.step(dt, input);
    assert.equal(m.bomb.progress, 0);
    assert.equal(m.player.acting, false);
  }
  hold(m, PLANT_SECONDS * 60 - 1);
  assert.equal(m.bomb.site, null);
  hold(m, 1);
  assert.equal(m.player.plants, 1);
  assert.equal(m.bomb.site, site);
  assert.equal(m.bomb.carrier, null);
  assert.equal(m.timer, BOMB_SECONDS);
  for (const a of m.agents.slice(0, 5)) a.alive = false;
  m.step(dt);
  assert.equal(m.phase, 'live');
  m.timer = dt;
  m.step(dt);
  assert.equal(m.reason, 'Bomb detonated');
  assert.equal(m.winner, 0);
});

test('defenders start on the opposite end; only they can buy kits and halve the uninterrupted hold', () => {
  for (const kit of [true, false]) {
    const m = fixture('defend');
    const p = m.player;
    assert.equal(m.attackers, 1);
    assert.equal(p.yaw, Math.PI);
    assert.deepEqual(point(p), m.map.enemySpawn[0]);
    assert.ok(m.agents.slice(1, 5).some((a) => a.kit));
    assert.ok(!m.agents.slice(5).some((a) => a.kit));
    if (kit) {
      assert.ok(m.buy('kit'));
      assert.ok(!m.buy('kit'));
      assert.equal(p.money, 2000 - KIT_PRICE);
    }
    m.skipBuy();
    assert.ok(!m.buy('kit'));
    const carrier = m.bomb.carrier;
    Object.assign(carrier, point(m.map.sites[0]));
    m.bomb.use(m, carrier, PLANT_SECONDS);
    hold(m, 20);
    assert.equal(m.bomb.user, null);
    Object.assign(p, m.bomb.position);
    assert.ok(m.bomb.use(m, m.agents[1], dt) === false);
    hold(m, 30);
    m.step(dt);
    assert.equal(m.bomb.progress, 0);
    hold(m, (DEFUSE_SECONDS * 60) / (kit ? 2 : 1) - 1);
    assert.equal(m.phase, 'live');
    hold(m, 1);
    assert.equal(m.reason, 'Bomb defused');
    assert.equal(m.winner, 0);
    assert.equal(p.defuses, 1);
    m.step(5);
    assert.equal(m.phase, 'buy');
    assert.equal(m.bomb.site, null);
    assert.equal(p.kit, kit);
  }
});

test('death clears progress, drops the case, and restricts recovery to reachable attackers', () => {
  const m = fixture('attack');
  m.skipBuy();
  const [p, ally, , , , enemy] = m.agents;
  Object.assign(p, point(m.map.sites[0]));
  hold(m, 60);
  while (p.alive) m.damage(enemy, p, false);
  assert.ok(m.bomb.dropped);
  assert.equal(m.bomb.progress, 0);
  Object.assign(enemy, point(p));
  m.step(dt);
  assert.equal(m.bomb.carrier, null);
  assert.equal(m.bomb.assignee, ally);
  m.map.blocks.push({ x: p.x, z: p.z + 0.55, w: 4, d: 0.1, h: 2 });
  Object.assign(ally, { x: p.x, z: p.z + 1.1 });
  m.step(dt);
  assert.equal(m.bomb.carrier, null);
  Object.assign(ally, point(p));
  m.step(dt);
  assert.equal(m.bomb.carrier, ally);
});

test('pre-plant timeout, elimination and the planted clock resolve for the right faction', () => {
  for (const role of ['attack', 'defend']) {
    for (const end of ['timeout', 'elimination', 'detonation']) {
      const m = fixture(role);
      m.skipBuy();
      if (end === 'detonation') {
        const carrier = m.bomb.carrier;
        Object.assign(carrier, point(m.map.sites[1]));
        m.bomb.use(m, carrier, PLANT_SECONDS);
      }
      if (end === 'elimination') {
        for (const a of m.agents) if (a.team !== m.attackers) a.alive = false;
      } else m.timer = dt;
      m.step(dt);
      assert.equal(m.winner, end === 'timeout' ? 1 - m.attackers : m.attackers);
    }
  }
});

test('a bot takes over a lost case, plants, and the defending AI completes a defuse', () => {
  const m = fixture('attack');
  delete m.bot;
  m.skipBuy();
  // Keep the two groups out of visual contact to test independent objective logic.
  for (const a of m.agents) a.skill = { ...a.skill, vision: 0 };
  while (m.player.alive) m.damage(m.agents[6], m.player, false);
  const events = new Set();
  for (let frame = 0; frame < 60 * 60 && m.phase === 'live'; frame++) {
    m.step(dt);
    for (const e of m.events) events.add(e.type);
  }
  for (const type of ['pickup', 'plant', 'defuse']) assert.ok(events.has(type), type);
  assert.equal(m.reason, 'Bomb defused');
});
