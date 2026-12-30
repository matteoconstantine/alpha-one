import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, WEAPONS, ARMOR_PRICE, DIFFICULTIES, dispersion, SPRINT_SPEED } from '../src/sim.js';
import { eyeHeight, passable, route, walkable } from '../src/spatial.js';
import { maps } from '../src/maps.js';

const dt = 1 / 60;
function advance(match, frames, input = {}) {
  for (let i = 0; i < frames; i++) match.step(dt, input);
}

function seed(value) {
  return () => (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

const wall = { x: 20, z: 35, w: 6, d: 1, h: 3 };
function arena(blocks = [], difficulty = 1) {
  return new Match(
    {
      width: 60,
      depth: 60,
      blocks,
      spawn: [{ x: 20, z: 40 }, ...[1, 2, 3, 4].map((x) => ({ x, z: 55 }))],
      enemySpawn: [51, 52, 53, 54, 55].map((x) => ({ x, z: 2 })),
      hostage: { x: 22, z: 40 },
      exit: { x: 20, z: 48 },
    },
    difficulty,
    () => 0.5,
  );
}

test('buy freezes play; purchases are validated and bots spend their own balances', () => {
  const m = arena();
  const p = m.player;
  assert.equal(m.buy('rifle'), false);
  assert.equal(m.buy('constructor'), false);
  assert.equal(m.buy('smg'), true);
  assert.equal(m.buy('smg'), false);
  assert.equal(p.money, ARMOR_PRICE);
  assert.equal(m.buy('armor'), true);
  for (const a of m.agents) {
    assert.equal(a.money, 0);
    assert.equal(a.weapon, 'smg');
    assert.equal(a.armor, 100);
  }
  advance(m, 1200, { forward: 1, fire: true, use: true });
  assert.equal(m.phase, 'live');
  assert.equal(p.z, 40);
  assert.equal(p.ammo, WEAPONS.smg.mag);
  assert.equal(m.hostage.leader, null);
  assert.equal(m.buy('pistol'), false);
  m.step(dt, { fire: true });
  assert.equal(p.ammo, WEAPONS.smg.mag - 1);
  m.step(dt, { reload: true });
  advance(m, Math.round(WEAPONS.smg.reload * 60) - 1, { fire: true });
  assert.ok(p.reload > 0);
  m.step(dt);
  assert.equal(p.ammo, WEAPONS.smg.mag);
  assert.equal(p.reserve, WEAPONS.smg.reserve - 1);
});

test('yaw, diagonal speed, wall sliding and map limits', () => {
  const m = arena([wall]);
  m.skipBuy();
  advance(m, 60, { forward: 1 });
  assert.ok(Math.abs(m.player.z - 35.82) < 1e-5);
  advance(m, 30, { forward: 1, right: 1 });
  assert.ok(m.player.x > 21 && m.player.x < 22 && m.player.z >= 35.82);
  advance(m, 60, { forward: 1, yaw: Math.PI / 2 });
  assert.ok(m.player.x > 26);
  m.player.x = 59.65;
  m.step(dt, { forward: 1 });
  assert.equal(m.player.x, 59.68);
});

test('closest hit honors cover height, head/body, armor and friendly fire', () => {
  for (const height of [3, 1]) {
    const m = arena([{ ...wall, h: height }]);
    const [, ally, , , , enemy] = m.agents;
    Object.assign(ally, { x: 20, z: 33 });
    Object.assign(enemy, { x: 20, z: 30 });
    m.skipBuy();
    m.step(dt, { fire: true });
    assert.equal(enemy.hp, 100);
    assert.equal(m.events[0].type, 'shot');
    if (height === 3) {
      assert.equal(m.events[0].z, 35.5);
      assert.equal(ally.hp, 100);
      assert.equal(enemy.target, null);
    } else {
      assert.equal(m.events[1].head, true);
      assert.equal(ally.hp, 73);
      assert.equal(ally.armor, 82);
      assert.equal(m.trace(m.player, 0, -0.06).head, false);
      assert.equal(m.trace(m.player, 0, -0.06).target, ally);
      assert.equal(m.trace(m.player, 0, 0.4).target, null);
    }
  }
});

test('a hostage cannot be recruited through a wall; escort moves to the exit around obstacles', () => {
  const m = arena([{ ...wall, x: 21, z: 40, w: 0.3, d: 4 }]);
  m.skipBuy();
  m.step(dt, { use: true });
  assert.equal(m.hostage.leader, null);
  m.player.x = 23;
  m.step(dt, { use: true });
  assert.equal(m.events[0].type, 'escort');
  assert.equal(m.hostage.leader, m.player);
  Object.assign(m.player, m.map.exit);
  for (let i = 0; i < 240 && m.phase === 'live'; i++) {
    m.step(dt);
    assert.ok(Math.abs(m.hostage.x - 21) >= 0.47 || Math.abs(m.hostage.z - 40) >= 2.32);
  }
  assert.equal(m.reason, 'Hostage rescued');
  assert.deepEqual(m.score, [1, 0]);
});

test('a civilian casualty ends the round and applies a penalty', () => {
  const m = arena();
  m.skipBuy();
  advance(m, 32, { yaw: Math.PI / 2, fire: true });
  assert.equal(m.reason, 'Hostage killed');
  assert.equal(m.winner, 1);
  assert.equal(m.player.kills, 0);
  assert.equal(m.player.money, 2900);
});

test('death drops escort, records assists, switches view and resets lost gear next round', () => {
  const m = arena();
  m.buy('smg');
  m.skipBuy();
  m.step(dt, { use: true });
  const [p, one, two, , , enemy, helper] = m.agents;
  m.damage(helper, p, false);
  while (p.alive) m.damage(enemy, p, false);
  assert.equal(p.deaths, 1);
  assert.equal(enemy.kills, 1);
  assert.equal(helper.assists, 1);
  assert.equal(m.hostage.leader, null);
  assert.equal(m.view, one);
  m.spectate();
  assert.equal(m.view, two);
  m.spectate(-1);
  assert.equal(m.view, one);
  while (one.alive) m.damage(enemy, one, false);
  assert.equal(m.view, two);
  m.timer = dt;
  advance(m, 301);
  assert.equal(m.round, 2);
  assert.equal(m.view, p);
  assert.equal(p.alive, true);
  assert.equal(p.weapon, 'pistol');
  assert.equal(enemy.weapon, 'rifle');
  assert.equal(two.weapon, 'smg');
});

test('time and elimination decide first to four, including a seventh round; final state freezes', () => {
  const m = arena();
  for (let i = 1; i <= 7; i++) {
    assert.equal(m.phase, 'buy');
    m.skipBuy();
    if (i % 2) {
      for (const a of m.agents.slice(6)) a.alive = false;
      Object.assign(m.agents[5], { x: 20, z: 37, hp: 1 });
      m.step(dt, { fire: true });
      assert.equal(m.reason, 'Team eliminated');
    } else {
      m.timer = dt;
      m.step(dt);
      assert.equal(m.reason, 'Time expired');
    }
    assert.equal(m.events.at(-1).type, 'round');
    advance(m, 300);
  }
  assert.equal(m.phase, 'over');
  assert.deepEqual(m.score, [4, 3]);
  assert.equal(m.player.kills, 4);
  assert.equal(m.winner, 0);
});

test('footsteps store a snapshot, not a visible target, even when crouched', () => {
  const m = arena([wall], 2);
  const enemy = m.agents[5];
  Object.assign(enemy, { x: 20, z: 34 });
  m.skipBuy();
  m.step(dt, { forward: 1, crouch: true });
  const heard = m.player.z;
  assert.equal(enemy.memory.z, heard);
  advance(m, 10, { forward: 1, crouch: true });
  assert.notEqual(m.player.z, heard);
  assert.equal(enemy.memory.z, heard);
  assert.equal(enemy.target, null);
  assert.equal(enemy.ammo, WEAPONS.smg.mag);
});

test('sprint changes speed and buffers a click until ready; crouch and aim override it', () => {
  const m = arena();
  m.skipBuy();
  const p = m.player;
  advance(m, 60, { forward: 1, sprint: true });
  assert.ok(p.sprint);
  assert.ok(Math.abs(40 - p.z - SPRINT_SPEED) < 1e-5);
  m.step(dt, { fire: true, sprint: true, forward: 1 });
  assert.ok(!p.sprint && p.ready);
  assert.equal(p.ammo, WEAPONS.pistol.mag);
  advance(m, 20);
  assert.equal(p.ammo, WEAPONS.pistol.mag - 1);
  advance(m, 20, { forward: 1, sprint: true, aim: true });
  assert.ok(!p.sprint && p.aim);
  advance(m, 20, { forward: 1, sprint: true, crouch: true });
  assert.ok(!p.sprint && !p.aim && p.crouch === 1);
});

test('crouch changes view, spread, hit volume and line of sight across low cover together', () => {
  const m = arena([{ ...wall, h: 1.43 }]);
  const p = m.player;
  const enemy = m.agents[5];
  Object.assign(enemy, { x: 20, z: 30 });
  const standing = dispersion(p);
  assert.ok(m.visible(enemy, p));
  assert.equal(m.trace(enemy, Math.PI, 0).target, p);
  for (let i = 0; i < 12; i++) m.control(dt, { crouch: true });
  assert.ok(Math.abs(eyeHeight(p) - 1.03) < 1e-6);
  assert.ok(dispersion(p) < standing);
  assert.equal(m.visible(enemy, p), false);
  assert.equal(m.trace(enemy, Math.PI, 0).target, null);
  assert.equal(m.trace(p, 0, 0).y, eyeHeight(p));
  m.map.blocks.length = 0;
  assert.equal(m.trace(enemy, Math.PI, 0).target, null);
  assert.equal(m.trace(enemy, Math.PI, -0.06).target, p);
  m.map.ceilings = [{ x: p.x, z: p.z, w: 6, d: 6, y: 3 }];
  assert.equal(m.trace(p, 0, Math.PI / 2).y, 3);
});

test('switching keeps independent ammo, cancels reload and retains both slots for survivors', () => {
  const m = arena();
  assert.ok(m.buy('smg'));
  assert.ok(!m.buy('kit'));
  m.skipBuy();
  const p = m.player;
  m.step(dt, { fire: true });
  m.step(dt, { reload: true });
  assert.ok(p.reload);
  m.step(dt, { slot: 2 });
  assert.equal(p.reload, 0);
  assert.equal(p.weapon, 'pistol');
  assert.equal(p.backup.ammo, WEAPONS.smg.mag - 1);
  advance(m, 18);
  m.step(dt, { fire: true });
  m.step(dt, { slot: 1 });
  assert.equal(p.ammo, WEAPONS.smg.mag - 1);
  assert.equal(p.backup.ammo, WEAPONS.pistol.mag - 1);
  m.step(dt, { slot: 2 });
  m.timer = dt;
  advance(m, 301);
  assert.equal(p.weapon, 'smg');
  assert.equal(p.ammo, WEAPONS.smg.mag);
  assert.equal(p.backup.ammo, WEAPONS.pistol.mag);
});

test('difficulty changes perception and reaction without granting a view through walls', () => {
  const delays = DIFFICULTIES.map((skill, index) => {
    const m = arena([wall], index);
    const enemy = m.agents[5];
    Object.assign(enemy, { x: 20, z: 30 });
    assert.equal(m.visible(enemy, m.player), false);
    m.map.blocks.length = 0;
    assert.equal(m.visible(enemy, m.player), true);
    enemy.yaw = 0;
    assert.equal(m.visible(enemy, m.player), false);
    enemy.yaw = Math.PI;
    m.skipBuy();
    for (let i = 0; i < 90; i++) {
      m.step(dt);
      if (m.events.some((e) => e.type === 'shot' && e.agent === enemy)) return i;
    }
    assert.fail(`No reaction from ${skill.name}`);
  });
  assert.ok(delays[0] > delays[1] && delays[1] > delays[2] && delays[2] > 10);
});

test('seeded replays reproduce bot navigation and combat on every map', () => {
  function replay(map) {
    const m = new Match(map, 1, seed(301));
    m.skipBuy();
    const shots = [];
    for (let i = 0; i < 2100 && m.phase === 'live'; i++) {
      m.step(dt);
      for (const e of m.events) if (e.type === 'shot') shots.push([i, e.agent.id, e.x, e.y, e.z]);
    }
    assert.ok(shots.length > 0, map.name);
    return [shots, m.score, m.agents.map((a) => [a.x, a.z, a.hp])];
  }
  for (const map of maps) assert.deepEqual(replay(map), replay(map));
});

test('Specialists split up on a report, but the report never tracks a moving player', () => {
  const m = arena([], 2);
  const spotter = m.agents[6],
    ally = m.agents[7];
  Object.assign(spotter, { x: 20, z: 30, scan: 0 });
  Object.assign(ally, { x: 10, z: 30, yaw: 0 });
  m.perceive(spotter, dt);
  assert.equal(spotter.target, m.player);
  assert.equal(ally.target, null);
  assert.equal(ally.memory.x, 20);
  assert.equal(m.destination(ally, dt), ally.memory.via);
  assert.equal(Math.abs(ally.memory.via.x - 20), 5);
  m.player.x = 28;
  assert.equal(ally.memory.x, 20);
});

test('the rescue squad can finish an escort with hostiles still alive on either map', () => {
  for (const map of maps) {
    const m = new Match(map, 0, seed(1103));
    // Isolate objective navigation from the outcome of a particular firefight.
    for (const a of m.agents) a.skill = { ...a.skill, vision: 0 };
    m.skipBuy();
    for (let frame = 0; frame < 105 * 60 && m.phase === 'live'; frame++) m.step(dt);
    assert.equal(m.reason, 'Hostage rescued');
    assert.equal(m.winner, 0);
    assert.notEqual(m.hostage.leader, m.player);
    assert.ok(m.agents.some((a) => a.team === 1 && a.alive));
  }
});

test('both spawns, the two entrances, and all objective areas are connected on each map', () => {
  for (const map of maps) {
    const m = new Match(map);
    for (const [spawn, direction] of [
      [map.spawn[0], -1],
      [map.enemySpawn[0], 1],
    ]) {
      const opening = { x: spawn.x, z: spawn.z + direction * SPRINT_SPEED };
      assert.ok(passable(map, spawn, opening), `${map.name}: player starts facing a wall`);
    }
    const room = map.ceilings[0];
    const front = room.z + room.d / 2;
    const entry = { x: room.x, z: front + 1 };
    const side = { x: map.shop.sideDoor.x + map.shop.side, z: map.shop.sideDoor.z };
    for (const goal of [...map.sites, map.hostage, map.exit, room, entry, side]) {
      assert.ok(walkable(map, goal), `${map.name}: ${JSON.stringify(goal)}`);
      for (const from of [...map.spawn, ...map.enemySpawn]) {
        assert.ok(walkable(map, from));
        assert.ok(route(map, m.graph, from, goal).length > 0);
      }
    }
    assert.equal(route(map, m.graph, entry, room).length, 1);
    assert.equal(route(map, m.graph, side, room).length, 1);
  }
});

for (const options of [
  { mode: 'rescue' },
  { mode: 'defusal', role: 'defend' },
  { mode: 'defusal', role: 'attack' },
]) {
  test(`complete ${options.role || options.mode} matches on every map and difficulty without stalling`, () => {
    for (const map of maps)
      for (const difficulty of [0, 1, 2]) {
        const m = new Match(map, difficulty, seed(442 + difficulty), options);
        const budget = 7 * (20 + 105 + 40 + 5) * 60;
        for (let frame = 0; frame < budget && m.phase !== 'over'; frame++) {
          m.step(dt, { forward: 1, fire: true, use: true });
          if (frame % 60 === 0)
            for (const a of m.bodies) {
              assert.ok(a.x >= 0 && a.z >= 0 && a.x <= map.width && a.z <= map.depth);
              assert.ok(a.hp >= 0 && a.hp <= 100);
            }
        }
        assert.equal(m.phase, 'over', `${map.name}: ${difficulty}`);
        assert.equal(m.score[m.winner], 4);
        assert.equal(m.score[0] + m.score[1], m.round);
      }
  });
}
