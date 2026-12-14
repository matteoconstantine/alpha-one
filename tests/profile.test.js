import test from 'node:test';
import assert from 'node:assert/strict';
import { load, save, rank, record } from '../src/profile.js';

test('finished matches persist rank, aggregate stats and the five latest scores', () => {
  const storage = new Map();
  const store = {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  };
  const profile = load(store);
  const match = {
    score: [4, 1],
    winner: 0,
    difficulty: 1,
    player: { kills: 6, assists: 2, deaths: 1 },
  };
  for (let n = 0; n < 6; n++) record(profile, match, 1);
  assert.equal(save(profile, store), true);
  const stored = load(store);
  assert.equal(stored.wins, 6);
  assert.equal(stored.rescues, 6);
  assert.equal(stored.kills, 36);
  assert.equal(stored.history.length, 5);
  assert.equal(rank(stored.rating).level, 2);
  match.winner = 1;
  match.score = [1, 4];
  const defeat = record(stored, match, 0);
  assert.ok(defeat.delta < 0);
  assert.equal(stored.matches, 7);
  assert.deepEqual(stored.history[1].score, [4, 1]);
});

test('private storage failures do not prevent playing or progressing in memory', () => {
  const profile = load({});
  assert.equal(rank(profile.rating).name, 'Rookie');
  assert.equal(save(profile, {}), false);
});

test('ignore corrupt save entries without discarding valid settings', () => {
  const profile = load({
    getItem: () =>
      JSON.stringify({
        map: -1,
        difficulty: 2,
        rating: 'bad',
        quality: 7,
        history: [null, {}, { score: [4, 0], map: 55 }],
      }),
  });
  assert.equal(profile.difficulty, 2);
  assert.equal(profile.rating, 0);
  assert.equal(profile.map, 0);
  assert.equal(profile.quality, 1);
  assert.deepEqual(profile.history, []);
});
