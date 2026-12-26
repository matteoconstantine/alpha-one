import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/sim.js';
import { maps } from '../src/maps.js';
import { MatchLog, reviewFrame } from '../src/recording.js';
import { record, load, save } from '../src/profile.js';

test('review captures final-tick events and interpolates positions without prematurely showing deaths', () => {
  const m = new Match(maps[0], 1, () => 0.5);
  m.skipBuy();
  const log = new MatchLog();
  const target = m.agents[5];
  m.player.yaw = Math.PI - 0.1;
  log.begin(m);
  m.player.yaw = -Math.PI + 0.1;
  m.player.x += 2;
  m.events.push({ type: 'shot', agent: m.player });
  m.damage(m.player, m.agents[2], false);
  log.step(m, 0.25);
  m.events.length = 0;
  target.hp = 13;
  m.events.push({ type: 'shot', agent: m.player });
  m.damage(m.player, target, true);
  m.finish(0, 'Team eliminated');
  log.step(m, 1 / 60);
  const round = log.rounds[0];
  assert.equal(round.winner, 0);
  assert.equal(round.events[0].target, target.id);
  assert.deepEqual(log.total, { shots: 2, hits: 1, kills: 1, headshots: 1, damage: 13 });
  assert.equal(reviewFrame(round, -1).agents[0].x, m.map.spawn[0].x);
  const halfway = reviewFrame(round, 0.125).agents[0];
  assert.equal(halfway.x, m.map.spawn[0].x + 1);
  assert.equal(halfway.yaw, Math.PI);
  m.startRound();
  assert.equal(reviewFrame(round, 0.26).agents[5].hp, 100);
  assert.equal(reviewFrame(round, 100).agents[5].hp, 0);
});

test('the planted timer reset leaves the tactical timeline continuous', () => {
  const m = new Match(maps[1], 0, () => 0.5, { mode: 'defusal', role: 'attack' });
  const log = new MatchLog();
  const { x, z } = m.map.sites[1];
  Object.assign(m.player, { x, z });
  m.skipBuy();
  log.begin(m);
  for (let i = 0; i < 181; i++) {
    m.step(1 / 60, { use: true });
    log.step(m, 1 / 60);
  }
  const round = log.rounds[0];
  assert.ok(round.frames.length <= 14);
  assert.ok(Math.abs(round.events.at(-1).t - 3) < 0.001);
  assert.equal(reviewFrame(round, 2.99).carrier, 0);
  assert.equal(reviewFrame(round, 3.01).site, 'B');
  assert.equal(reviewFrame(round, 3.01).carrier, undefined);
});

test('operation medals survive history eviction and can only improve on a win', () => {
  let data;
  const store = { getItem: () => data, setItem: (_, value) => (data = value) };
  const profile = load(store);
  const m = new Match(maps[1], 2);
  m.winner = 0;
  m.score = [4, 1];
  record(profile, m);
  m.difficulty = 0;
  record(profile, m);
  m.role = 'defend';
  m.mode = 'defusal';
  m.score = [2, 4];
  m.winner = 1;
  for (let i = 0; i < 6; i++) record(profile, m);
  save(profile, store);
  assert.deepEqual(load(store).medals, { 'sunfall/rescue': 2 });
});
