// Geometry shared by navigation, perception and both objective types.
export const RADIUS = 0.32;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const point = ({ x, z }) => ({ x, z });
export const eyeHeight = (a) => 1.6 - 0.57 * (a.crouch || 0);

// Intersect a parametrized 3D segment with a solid block. For navigation use
// dy=0, y=0 and expand the sides by the moving body's clearance.
export function blockHit(p, y, dx, dy, dz, b, margin = 0) {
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

function clear(map, a, b, margin) {
  for (const wall of map.blocks) {
    if (blockHit(a, 0, b.x - a.x, 0, b.z - a.z, wall, margin) !== Infinity) return false;
  }
  return true;
}

// Unlike navigation, sight can pass over low cover. Interpolate both eye
// heights along the segment so the same obstacle works from either side.
export function sight(map, a, b) {
  const y = eyeHeight(a);
  const dy = eyeHeight(b) - y;
  for (const wall of map.blocks) {
    if (wall.h >= Math.min(y, y + dy) && blockHit(a, y, b.x - a.x, dy, b.z - a.z, wall) !== Infinity)
      return false;
  }
  return true;
}

export function walkable(map, p) {
  return (
    p.x >= RADIUS &&
    p.z >= RADIUS &&
    p.x <= map.width - RADIUS &&
    p.z <= map.depth - RADIUS &&
    clear(map, p, p, RADIUS)
  );
}

export function move(map, p, dx, dz) {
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
export const passable = (map, a, b) => clear(map, a, b, RADIUS - 1e-6);
export function buildGraph(map) {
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
export function route(map, nodes, start, goal) {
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
