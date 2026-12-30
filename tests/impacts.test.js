import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/sim.js';
import { maps } from '../src/maps.js';

test('shots that strike scenery report a surface and a usable normal', () => {
  const match = new Match(maps[0], 1, () => 0.5);
  const hit = match.trace({ ...match.player, pitch: -1.2 }, match.player.yaw, -1.2, true);
  assert.equal(hit.target, null);
  assert.ok(hit.y < 0.05);
  assert.equal(hit.surface, 'stone');
  assert.ok(hit.ny > 0.8);
});

test('shots into open sky leave no impact surface', () => {
  const match = new Match(maps[1], 1, () => 0.5);
  const hit = match.trace({ ...match.player, pitch: 1.2 }, match.player.yaw, 1.2, true);
  assert.equal(hit.surface, null);
});
