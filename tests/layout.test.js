import test from 'node:test';
import assert from 'node:assert/strict';
import { facades } from '../src/buildings.js';
import { maps } from '../src/maps.js';
import { Match } from '../src/sim.js';
import { bearing, distance, passable, route, sight, walkable } from '../src/spatial.js';

for (const map of maps) {
  const pump = map.id === 'blackridge';
  const roof = map.ceilings[1];

  test(`${map.name}: all three hall doorways admit bodies and shots; the ceiling stops shots`, () => {
    const match = new Match(map);
    const entrances = [];
    // Sample the rendered jamb locations, including the two mirrored elevations.
    facades(null, map.hall, ({ p, door }) => {
      if (!door) return;
      const point = (u, v) => {
        const [x, , z] = p(u, 0, v);
        return { x, z };
      };
      const { u, width } = door;
      const outside = point(u, 1);
      const inside = point(u, -1);
      entrances.push(outside);
      assert.ok(passable(map, outside, inside));
      assert.ok(sight(map, outside, inside));
      assert.ok(distance(outside, match.trace(outside, bearing(outside, inside), 0)) > 2);
      for (const s of [-1, 1]) {
        assert.ok(walkable(map, point(u + s * (width / 2 - 0.4), -0.2)));
        assert.ok(!walkable(map, point(u + (s * width) / 2, -0.2)));
      }
    });
    assert.equal(entrances.length, 3);
    for (const to of [...entrances, roof]) {
      assert.ok(walkable(map, to));
      for (const from of [...map.spawn, ...map.enemySpawn, map.hostage, map.exit, ...map.sites])
        assert.ok(route(map, match.graph, from, to).length);
    }
    assert.equal(match.trace(roof, 0, Math.PI / 2).y, roof.y);
  });

  test(`${map.name}: bots cut through cover without a straight shot between opposite streets`, () => {
    const match = new Match(map);
    const a = pump ? { x: 34, z: 48 } : { x: 14.5, z: 15.65 };
    const b = pump ? { x: 36.25, z: 32 } : { x: 27.5, z: 18.2 };
    assert.ok(!sight(map, a, b));
    assert.ok(distance(a, match.trace(a, bearing(a, b), 0)) < distance(a, b));
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      const path = route(map, match.graph, from, to);
      assert.deepEqual(path.at(-1), to);
      let at = from;
      for (const next of path) {
        assert.ok(passable(map, at, next));
        if (next !== path.at(-1)) {
          assert.ok(Math.abs(next.x - roof.x) < roof.w / 2 && Math.abs(next.z - roof.z) < roof.d / 2);
        }
        at = next;
      }
    }
  });
}
