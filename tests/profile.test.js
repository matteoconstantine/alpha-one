import test from 'node:test';
import assert from 'node:assert/strict';
import { load, save, rank, record, locationName } from '../src/profile.js';
import { maps } from '../src/maps.js';

test('finished matches persist rank, aggregate stats and the five latest scores', () => {
  const storage = new Map();
  const store = {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  };
  const profile = load(store);
  const match = {
    mode: 'rescue',
    role: 'rescue',
    score: [4, 1],
    winner: 0,
    difficulty: 1,
    player: { kills: 6, assists: 2, deaths: 1, rescues: 1, plants: 0, defuses: 0 },
  };
  for (let n = 0; n < 6; n++) record(profile, match);
  assert.equal(save(profile, store), true);
  const stored = load(store);
  assert.equal(stored.wins, 6);
  assert.equal(stored.rescues, 6);
  assert.equal(stored.kills, 36);
  assert.equal(stored.history.length, 5);
  assert.equal(rank(stored.rating).level, 2);
  match.winner = 1;
  match.score = [1, 4];
  match.mode = 'defusal';
  match.role = 'attack';
  match.player.rescues = 0;
  match.player.plants = 2;
  const defeat = record(stored, match);
  assert.ok(defeat.delta < 0);
  assert.equal(stored.matches, 7);
  assert.equal(stored.plants, 2);
  assert.equal(stored.rescues, 6);
  save(stored, store);
  assert.deepEqual(load(store).history[0], defeat);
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
  assert.equal(profile.map, 'blackridge');
  assert.ok(!('quality' in profile));
  assert.deepEqual(profile.history, []);
});

test('existing ranks and rescue history survive migration, obsolete preferences do not', () => {
  const old = {
    quality: 0,
    rating: 205,
    rescues: 7,
    history: [{ score: [4, 3], map: 1, difficulty: 1, delta: 29 }],
  };
  const profile = load({ getItem: () => JSON.stringify(old) });
  assert.equal(profile.rating, 205);
  assert.equal(profile.rescues, 7);
  assert.equal(profile.plants, 0);
  assert.deepEqual(profile.history[0], {
    ...old.history[0],
    map: 'port-ember',
    mode: 'rescue',
    role: 'rescue',
  });
  assert.ok(!('quality' in profile));
});

test('the two climates have stable IDs and archived results never get relabeled or deployed', () => {
  assert.deepEqual(
    maps.map(({ id, climate }) => [id, climate]),
    [
      ['blackridge', 'Temperate'],
      ['sunfall', 'Subtropical'],
    ],
  );
  for (const [selection, id] of ['blackridge', 'blackridge', 'sunfall'].entries()) {
    const history = [0, 1, 2].map((map) => ({ map, score: [2, 4], difficulty: 2, delta: -8 }));
    let data = JSON.stringify({ map: selection, history, difficulty: 2 });
    const store = { getItem: () => data, setItem: (_, value) => (data = value) };
    const profile = load(store);
    assert.equal(profile.map, id);
    assert.equal(profile.difficulty, 2);
    assert.deepEqual(
      profile.history.map((m) => locationName(m.map)),
      ['Blackridge', 'Port Ember', 'Sunfall'],
    );
    save(profile, store);
    assert.deepEqual(load(store), profile);
  }
});

test('saves from before the rename move to the new storage key', () => {
  const storage = new Map([['alpha-one-v1', JSON.stringify({ rating: 205, map: 'sunfall' })]]);
  const store = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  const profile = load(store);
  assert.equal(profile.rating, 205);
  assert.equal(profile.map, 'sunfall');
  assert.deepEqual([...storage.keys()], ['open-strike-v1']);
  storage.set('alpha-one-v1', JSON.stringify({ rating: 5 }));
  assert.equal(load(store).rating, 205);
  const readOnly = { getItem: (key) => (key === 'alpha-one-v1' ? '{"rating":120}' : null) };
  assert.equal(load(readOnly).rating, 120);
});
