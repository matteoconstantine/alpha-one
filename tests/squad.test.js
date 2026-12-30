import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/sim.js';
import { maps } from '../src/maps.js';
import { callout, RALLY_SECONDS } from '../src/squad.js';
import { distance, point, walkable } from '../src/spatial.js';

const tick = 1 / 60;
function fixture(map = maps[0], role = 'defend') {
  const m = new Match(map, 1, () => 0.35, { mode: 'defusal', role });
  for (const a of m.agents) a.skill = { ...a.skill, vision: 0 };
  return m;
}

test('two squadmates take a reachable rally, sprint, hold clear of each other and release on expiry', () => {
  for (const map of maps) {
    const m = fixture(map, 'attack');
    const s = m.squad;
    const destination = map.ceilings[0];
    assert.ok(s.place(m, destination));
    const order = s.rally;
    assert.equal(order.responders.length, 2);
    assert.equal(s.place(m, map.blocks[0]), false);
    assert.equal(s.place(m, { x: -1, z: 8 }), false);
    assert.equal(s.rally, order);
    m.step(tick);
    assert.equal(order.ttl, RALLY_SECONDS);
    m.skipBuy();
    m.step(tick);
    for (const a of order.responders) {
      assert.equal(a.team, 0);
      assert.notEqual(a, m.player);
      assert.equal(a.sprint, true);
    }
    for (let i = 1; i < RALLY_SECONDS * 60 - 1; i++) m.step(tick);
    for (const a of order.responders) assert.ok(distance(a, destination) < 1.6);
    assert.ok(distance(...order.responders) > 0.5);
    m.step(tick);
    assert.equal(s.rally, null);
  }
});

test('a sightline mark stops at cover, ignores actors, and cannot commandeer a defuser', () => {
  const m = fixture(maps[0], 'attack');
  const { player, squad } = m;
  m.skipBuy();
  m.step(tick, { mark: true });
  assert.equal(m.events[0].accepted, true);
  assert.ok(walkable(m.map, squad.rally));
  const position = point(squad.rally);
  assert.ok(position.z > 31 && position.z < 32, 'stops on the near side of Intake');
  Object.assign(m.agents[8], { x: player.x, z: player.z - 3 });
  assert.ok(squad.mark(m));
  assert.deepEqual(point(squad.rally), position);
  const [first, second] = squad.rally.responders;
  m.bomb.assignee = first;
  second.alive = false;
  squad.step(m, tick);
  assert.equal(squad.rally, null);
  player.alive = false;
  assert.equal(squad.place(m, position), false);
});

test('only a visual acquisition by an Ally sends a short-lived position, never a live target', () => {
  const m = new Match(maps[0]);
  const ally = m.agents[1];
  const enemy = m.agents[7];
  Object.assign(ally, { x: 22, z: 41, yaw: 0, scan: 0 });
  Object.assign(enemy, { x: 22, z: 36, yaw: Math.PI, scan: 0 });
  m.skipBuy();
  m.perceive(enemy, tick);
  assert.equal(m.squad.contact, null);
  m.perceive(ally, tick);
  const contact = m.events.find((e) => e.type === 'contact');
  assert.equal(contact.agent, ally);
  assert.deepEqual(contact.position, point(enemy));
  enemy.x += 2;
  assert.equal(m.squad.contact.x, 22);
  m.squad.step(m, 3);
  assert.equal(m.squad.contact, null);
  assert.equal(callout(m.map, m.map.ceilings[0]), 'Tram depot');
});
