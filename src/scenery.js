import { Quaternion, Vector3 } from 'three';
import { skylines } from './maps.js';

// All distances in metres. +u is screen right, +v toward the viewer. This
// keeps lettering, beam ends and fittings registered, even on oblique spans.
const up = new Vector3(0, 1, 0);
const tau = Math.PI * 2;
const ink = 0x192833,
  iron = 0x3b4b54,
  zinc = 0x9caeb0,
  ivory = 0xfff2d1;
const amber = 0xd89b3d,
  rust = 0x9e482e,
  coral = 0xc45442;

function frame(g, x, z, yaw = 0) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const q = new Quaternion().setFromAxisAngle(up, yaw);
  const point = (u, y, v = 0) => [x + c * u + s * v, y, z - s * u + c * v];
  function box(u, y, v, w, h, d, tint, type = 'steel') {
    g.instance(type, 'box', tint, ...point(u, y, v), w, h, d, q);
  }
  function rectangle(u, y, v, w, h) {
    const l = u - w / 2,
      r = u + w / 2;
    return [point(l, y - h / 2, v), point(r, y - h / 2, v), point(r, y + h / 2, v), point(l, y + h / 2, v)];
  }
  function panel(u, y, v, w, h, tint, type = 'distant') {
    g.quad(...rectangle(u, y, v, w, h), tint, type);
  }
  function sign(u, y, v, w, text, bg = '#293e37', fg = '#fff0c8') {
    box(u, y, v - 0.075, w + 0.16, w / 4 + 0.15, 0.12, ink);
    g.sign(rectangle(u, y, v, w, w / 4), text, bg, fg);
  }
  return { point, box, panel, sign };
}

function beam(g, a, b, width, tint, type = 'steel', shape = 'box') {
  const center = new Vector3(...a);
  const dir = new Vector3(...b).sub(center);
  center.addScaledVector(dir, 0.5);
  const length = dir.length();
  const q = new Quaternion().setFromUnitVectors(up, dir.normalize());
  g.instance(type, shape, tint, ...center, width, length, width, q);
}

function rail(f, start, end, y, v, tint = amber, spacing = 1.8) {
  const n = Math.ceil((end - start) / spacing);
  for (let i = 0; i <= n; i++) f.box(start + ((end - start) * i) / n, y + 0.48, v, 0.065, 1, 0.065, iron);
  for (const h of [0.45, 0.99]) f.box((start + end) / 2, y + h, v, end - start + 0.07, 0.075, 0.075, tint);
}

function antenna(g, x, y, z, h) {
  const f = frame(g, x, z);
  f.box(0, y + h / 2, 0, 0.13, h, 0.13, zinc);
  f.box(0, y + h * 0.22, 0, 0.32, h * 0.44, 0.32, iron);
  for (const k of [0.45, 0.67]) f.box(0, y + h * k, 0, 1.1, 0.09, 0.09, zinc);
  f.box(0, y + h, 0, 0.23, 0.25, 0.23, 0xff3420, 'light');
}

// Concrete bays, vertical spines, and continuous balconies each have a
// different rhythm. Only draw windows on elevations visible from the site.
const finishes = {
  mill: { wall: 0x777b76, trim: 0x9b9b8f, glass: 0x354446 },
  lodge: { wall: 0xc3af91, trim: 0x684632, glass: 0x475452 },
  terrace: { wall: 0xc3c6ae, trim: 0xfff7e1, glass: 0x4c737a },
  deco: { wall: 0xe1a474, trim: 0xffeed5, glass: 0x466776 },
};

function highRise(g, map, { x, z, w, d, h, style }) {
  const { wall, trim, glass } = finishes[style];
  const hotel = style === 'deco' || style === 'terrace';
  const floors = Math.floor((h - 4) / 2.7),
    pitch = (h - 4) / floors;
  const mass = frame(g, x, z);
  mass.box(0, 0, 0, w + 1.8, 2.2, d + 1.8, iron, 'distant');
  mass.box(0, h / 2, 0, w, h, d, wall, 'distant');
  mass.box(0, h, 0, w + 0.45, 0.48, d + 0.45, trim, 'distant');
  if (style === 'terrace') {
    for (let i = 0; i < floors; i++) mass.box(0, 4 + i * pitch, 0, w + 1.2, 0.29, d + 1.2, trim, 'distant');
  }
  const faces = [
    [z + d / 2 < map.depth, 0, w, d],
    [z - d / 2 > 0, Math.PI, w, d],
    [x + w / 2 < map.width, tau / 4, d, w],
    [x - w / 2 > 0, -tau / 4, d, w],
  ];
  for (const [visible, yaw, width, depth] of faces) {
    if (!visible) continue;
    const f = frame(g, x, z, yaw),
      v = depth / 2;
    const bays = Math.round(width / (style === 'mill' ? 2.6 : 1.65)),
      gap = (width - 0.7) / bays;
    for (let i = 0; i < floors; i++) {
      const y = 4 + (i + 0.5) * pitch;
      const open = g.rand() < 0.04;
      f.panel(0, y, v + 0.025, width - 0.5, pitch * 0.72, glass);
      for (let j = 0; j < bays; j++) {
        const u = (j - bays / 2 + 0.5) * gap;
        const lit = g.rand() < (open ? 0.32 : 0.015);
        const tint = lit ? (g.rand() < 0.4 ? 0xe6bd88 : 0xb39168) : hotel ? 0x89b5bf : 0x9e8e85;
        if (lit || g.rand() < 0.16)
          f.panel(u, y + 0.1, v + 0.055, gap - 0.25, pitch * 0.47, tint, lit ? 'light' : 'glass');
      }
      if (style === 'terrace') f.panel(0, 4.42 + i * pitch, v + 0.56, width + 0.9, 0.62, 0x90d5d4, 'glass');
    }
    for (let j = 0; j <= bays; j++) {
      const thick = style === 'mill' || (style === 'deco' && j % 2 === 0);
      f.box((j - bays / 2) * gap, h / 2, v + 0.08, thick ? 0.4 : 0.1, h, thick ? 0.38 : 0.2, trim, 'distant');
    }
    if (style === 'deco') {
      const u = width / 2 - 1;
      f.box(u, h / 2 + 1, v + 0.3, 1.55, h + 2, 0.8, trim, 'distant');
    }
  }
  if (style === 'lodge') {
    for (const s of [-1, 1]) {
      const edge = s * (d / 2 + 0.85),
        end = w / 2 + 0.85;
      g.quad(
        mass.point(-end, h, edge),
        mass.point(end, h, edge),
        mass.point(end, h + 2.5, 0),
        mass.point(-end, h + 2.5, 0),
        0x573928,
        'distant',
      );
      mass.box(0, h + 0.02, edge, w + 1.78, 0.31, 0.18, 0x443a32, 'distant');
    }
    mass.box(-w * 0.21, h + 1.6, -0.8, 0.75, 3.6, 0.83, 0x774d39, 'distant');
  } else if (style === 'deco') {
    // Recess the penthouse, with a shaded reveal between tiers.
    for (let i = 0; i < 3; i++) {
      const k = 0.83 - i * 0.2;
      mass.box(0, h + i * 1.65 + 0.82, 0, w * k, 1.67, d * k, trim, 'distant');
      mass.box(0, h + i * 1.65 + 1.42, 0, w * k + 0.1, 0.16, d * k + 0.1, iron, 'distant');
    }
  } else {
    mass.box(-w * 0.12, h + 0.95, 0, w * 0.62, 1.9, d * 0.55, wall, 'distant');
    if (style === 'mill') {
      for (const u of [0.27, 0.38]) mass.box(w * u, h + 1.7, 0, 0.6, 3.4, 1.1, iron, 'distant');
    } else {
      mass.box(0, h + 0.3, 0, w + 0.23, 0.19, d + 0.23, trim, 'distant');
    }
  }
}

// Enamel notice frames with peeling delivery slips and paper bulletins.
function notices(g, x, z, yaw, text) {
  const f = frame(g, x, z, yaw);
  f.box(0, 1.36, -0.02, 1.35, 1.66, 0.13, iron);
  f.box(0, 1.36, 0.052, 1.27, 1.58, 0.02, zinc);
  f.box(0, 1.23, 0.065, 1.18, 1.19, 0.022, 0x77553c, 'wood');
  f.sign(0, 1.99, 0.083, 0.97, text);
  for (let i = 0; i < 5; i++) {
    const u = ((i % 3) - 1) * 0.36 + (i > 2 ? 0.13 : 0),
      y = i > 2 ? 0.98 : 1.49;
    f.panel(u, y, 0.085, 0.32, 0.42, i % 2 ? 0xe9e3c9 : 0xc1be99, 'stone');
    f.panel(u, y + 0.09, 0.09, 0.24, 0.039, i % 2 ? iron : rust);
    for (let k = 0; k < 6; k++) f.panel(u, y + 0.02 - k * 0.029, 0.09, 0.23 - g.rand() * 0.07, 0.01, iron);
  }
}

// Roof heights come from the plant footprints. Put both bearing frames on
// solid roofs, with a pair of slung supply lines tucked below the walkway.
function serviceBridge(g, [x, a, z], [endX, b, endZ], text) {
  const length = Math.hypot(endX - x, endZ - z);
  const f = frame(g, x, z, Math.atan2(z - endZ, endX - x));
  const y = Math.max(a, b) + 1.2;
  f.box(length / 2, y - 0.08, 0, length + 0.6, 0.16, 1.74, iron);
  for (const side of [-1, 1]) {
    const v = side * 0.8;
    f.box(length / 2, y - 0.19, v, length + 0.6, 0.36, 0.16, 0x31505a);
    f.box(length / 2, y - 0.12, v * 1.1, length + 0.58, 0.064, 0.04, amber);
    rail(f, 0, length, y, v);
    const pipeAt = (u) => f.point(u, y - 0.73, v / 2);
    beam(g, pipeAt(0), pipeAt(length), 0.5, side > 0 ? rust : zinc, 'steel', 'cylinder');
    for (const [u, roof] of [
      [0, a],
      [length, b],
    ]) {
      f.box(u, (y + roof) / 2, v, 0.27, y - roof, 0.27, iron);
      f.box(u, roof + 0.2, v, 0.54, 0.32, 0.54, 0x9d9d90);
      f.box(u, y - 0.73, v / 2, 0.59, 0.59, 0.59, iron);
      beam(g, f.point(u, roof, v / 2), pipeAt(u), 0.5, rust, 'steel', 'cylinder');
      const knee = Math.min(1.8, y - roof - 0.33);
      beam(g, f.point(u, y - knee, v), f.point(u === 0 ? knee : u - knee, y - 0.22, v), 0.16, zinc);
    }
    const n = Math.round(length / 2.5);
    for (let i = 1; i < n; i++) {
      const u = (i * length) / n;
      beam(g, pipeAt(u - 0.07), pipeAt(u + 0.07), 0.6, iron, 'steel', 'cylinder');
      f.box(u, y - 0.69, v, 0.1, 0.78, 0.1, iron);
      if (side === 1) f.box(u, y - 1.04, 0, 0.12, 0.11, 1.75, iron);
      if (i % 2 === 1) {
        f.box(u, y - 0.33, 1.24 * v, 1.23, 0.19, 0.35, ink);
        f.box(u, y - 0.44, 1.24 * v, 1.04, 0.052, 0.24, 0xffde99, 'light');
      }
    }
  }
  f.sign(length * 0.64, y + 0.51, 0.91, 3.62, text);
}

// Blackridge: the flood gates, control rooms and truss sit in the cut
// between the wooded hills. Three sluices are spilling after the storm.
function spillway(g) {
  const f = frame(g, 23, -6);
  f.box(0, 6.9, -3, 44, 15.8, 6, 0x657378, 'distant');
  f.box(0, 14.8, 0, 44.6, 0.55, 2.8, iron, 'distant');
  f.box(0, -0.53, 3, 31, 0.81, 4.8, 0x38848c, 'glass');
  rail(f, -15, 15, 15.07, 1.28);
  for (let u = -15; u <= 15; u += 6) {
    f.box(u, 7.3, 0.49, 1.25, 15.2, 1.2, 0x9aa6a9, 'distant');
    beam(g, f.point(u, -0.4, 4.4), f.point(u, 12.5, 0.32), 1.2, 0x94a5a2, 'distant');
    f.box(u, 13.4, 1.19, 0.68, 1.25, 0.45, iron);
    f.box(u, 13.4, 1.44, 0.39, 0.86, 0.11, amber, 'light');
  }
  for (const u of [-12, -6, 0, 6, 12]) {
    f.box(u, 6.8, 0.1, 4.8, 13.5, 0.42, ink, 'distant');
    for (let y = 1; y < 14; y++) f.box(u, y, 0.39, 4.68, 0.13, 0.28, iron, 'distant');
    f.box(u, 13.98, 0.36, 4.35, 0.2, 0.75, rust);
    if (u === -6 || u === 12) continue;
    // Sloped sheets and broken, tapering lines of white water.
    f.box(u, 11.52, 0.43, 4.4, 0.12, 0.48, zinc);
    const water = (x, t, edge = 0) => f.point(u + x, 11.5 - 11.8 * t, 0.6 + 3.8 * t + edge);
    g.quad(water(-2.28, 1), water(2.28, 1), water(2.15, 0), water(-2.15, 0), 0x649da9, 'glass');
    for (let i = 0; i < 38; i++) {
      const x = g.rand() * 4.2 - 2.1,
        a = g.rand() * 0.93,
        b = Math.min(1, a + g.rand() * 0.54 + 0.06);
      g.quad(
        water(x, b, 0.04),
        water(x + 0.13, b, 0.04),
        water(x + 0.03, a, 0.04),
        water(x, a, 0.04),
        i % 3 ? 0xb9e1df : 0x7abdcf,
        'distant',
      );
    }
  }

  for (const [u, h] of [
    [-18.5, 29],
    [18.5, 26],
  ]) {
    f.box(u, h / 2 - 2, -2, 6.6, h - 2, 6.6, 0x92a1a4, 'distant');
    for (const side of [-1, 1]) {
      const x = u + side * 2.45;
      f.box(x, h / 2 - 2, 1.37, 0.86, h - 3, 0.81, iron, 'distant');
      f.box(x, h / 2, 1.79, 0.16, h - 6.4, 0.1, zinc);
    }
    f.box(u, h - 1.48, -2, 7.5, 2.86, 7.6, 0x2b4f5c, 'glass');
    for (let i = -3; i <= 3; i++) {
      f.box(u + i * 1.19, h - 1.49, 1.8, 0.14, 2.95, 0.22, zinc);
      if (i < 3 && i % 2) f.panel(u + i * 1.19 + 0.59, h - 1.49, 1.84, 1.07, 2.68, 0xb8844f, 'light');
    }
    f.box(u, h - 2.97, -2, 8.55, 0.6, 8.5, rust);
    f.box(u, h, -2, 8.3, 0.44, 8.4, iron);
    f.box(u, h - 0.21, 2.16, 7.9, 0.09, 0.2, zinc);
    antenna(g, 23 + u, h + 0.15, -8, 5.4);
    f.sign(u, h - 4.65, 1.45, 3.8, u < 0 ? 'INTAKE' : 'OUTLET', '#32271f', '#ffce96');
  }
  for (const y of [20.4, 23.4]) f.box(0, y, 0, 31, 0.31, 2.5, iron);
  for (let i = -5; i < 5; i++) {
    const y = i % 2 ? 20.4 : 23.4;
    for (const v of [-1, 1]) beam(g, f.point(i * 3, y, v), f.point(i * 3 + 3, 43.8 - y, v), 0.22, rust);
  }
  f.sign(0, 21.9, 1.32, 11.8, 'BLACKRIDGE');
}

function alpinePass(g) {
  // One distant snow line, broken by exposed rock, behind the much
  // darker foothills. Keep the saddle open over the central reservoir.
  const peaks = [
    [-88, 16],
    [-62, 41],
    [-51, 35],
    [-33, 54],
    [-25, 47],
    [-19, 51],
    [1, 29],
    [17, 34],
    [33, 22],
    [43, 37],
    [48, 35],
    [61, 52],
    [76, 43],
    [91, 26],
    [119, 12],
  ];
  let previous;
  for (let i = 1; i < peaks.length; i++) {
    const [a, low] = peaks[i - 1],
      [b, high] = peaks[i];
    for (let x = a; x < b; x++) {
      const h = low + ((high - low) * (x - a)) / (b - a) + g.rand() * 1.9;
      const z = -50 + Math.sin(x * 0.21) * 3 + g.rand() * 2;
      const snow = 0.1 + Math.max(0, h - 36) * (0.14 + g.rand() * 0.48);
      // From the yard the valley walls are almost edge-on. Sloping strata
      // give the exposed rock its own silhouette beneath the broken snow line.
      const section = [[x, -1, -32]];
      for (let j = 1; j < 7; j++) {
        const f = j / 7;
        const fold = Math.sin(x * 0.47 + j) + 0.6 * Math.sin(x * 2.2 - j * 0.4);
        section.push([
          x + 2.2 * Math.sin(f * Math.PI) * Math.cos(0.21 * x + j * 0.8),
          f * (h - snow) + fold * 0.9,
          z + (1 - f) * 18 + fold * 1.8 + snow * f * 0.55,
        ]);
      }
      section.push([x, h - snow, z + snow * 0.55], [x, h, z]);
      if (previous) {
        for (let j = 1; j < section.length; j++) {
          const tint = j === 8 ? 0xfafaff : j < 5 ? 0x526c6c : 0x8899a5;
          g.quad(previous[j - 1], section[j - 1], section[j], previous[j], tint, 'stone', [
            x / 7,
            (j - 1) / 2,
            (x + 1) / 7,
            j / 2,
          ]);
        }
      }
      previous = section;
    }
  }
  for (const x of [1, 2.3, 4.1, 5.7, 40.7, 41.9, 43.4, 44.87]) {
    const h = 4 + 4 * g.rand(),
      z = -2.9 + g.rand() * 0.9;
    for (const yaw of [0.31, 1.88]) {
      const tree = frame(g, x, z, yaw);
      tree.panel(0, (h - 1) / 2, 0, h * 0.52, h + 1, 0xc6e2c7, 'pine');
    }
  }
}

function switchyard(g) {
  // Pick up the two conductors at the existing pylon's crossarm and run
  // them up to ceramic bushings on the roof of the east control room.
  for (const side of [-1, 1]) {
    const x = 41.5 + 2.35 * side;
    const line = (t) => [
      31 + side * 3 + (x - 31 - side * 3) * t,
      18.6 + t * 12.4 - Math.sin(t * Math.PI) * 0.66,
      4 - t * 11,
    ];
    beam(g, [x, 26, -7], [x, 31, -7], 0.22, iron);
    for (let i = 0; i < 9; i++) beam(g, line(i / 9), line((i + 1) / 9), 0.061, ink);
    for (const [u, h, z] of [
      [x, 31, -7],
      [31 + side * 3, 18.6, 4],
      [1 + side * 3, 18.6, 35],
    ]) {
      beam(g, [u, h - 1.3, z], [u, h, z], 0.115, iron);
      for (let i = 1; i <= 6; i++)
        g.instance('steel', 'cylinder', 0x83b6b2, u, h - 0.19 * i, z, 0.4, 0.086, 0.4);
      g.instance('light', 'box', coral, u, h + 0.09, z, 0.18, 0.22, 0.18);
    }
  }
}

function blackridge(g) {
  spillway(g);
  alpinePass(g);
  switchyard(g);
  serviceBridge(g, [10.25, 7, 42.5], [32.5, 8, 36.25], 'PUMP  01');
  serviceBridge(g, [10.6, 7, 13.3], [25.5, 7, 13.35], 'GRID  03');
  serviceBridge(g, [39.65, 5, 22.55], [39.6, 8, 34.35], 'SUPPLY');
  notices(g, 20, 0, 0, 'STAFF');
  notices(g, 26, 56, Math.PI, 'ROUTES');
  notices(g, 0, 22, tau / 4, 'RIVER WALK');
  notices(g, 46, 50, -tau / 4, 'DEPOT');

  // The intake's original orange bands, front placard and top rail stay
  // clear. Mount a gauge strip and work lights on the bare portions.
  g.rod([24, 7.35, 28], [24, 7.65, 28], 2.8, iron, 2.8, 32);
  g.rod([24, 7.45, 28], [24, 7.55, 28], 2.82, zinc, 2.82, 32);
  for (let i = 0; i < 20; i++) {
    const f = frame(g, 24, 28, (i * tau) / 20);
    f.box(0, 5.16, 2.77, 0.075, 1.52, 0.09, iron);
    if (i % 4 === 2) {
      f.box(0, 9.06, 2.77, 0.18, 0.13, 0.18, iron);
      f.box(0, 9.2, 2.77, 0.12, 0.19, 0.12, amber, 'light');
    }
  }
  const base = frame(g, 24, 31);
  for (const u of [-2.61, 2.61]) {
    base.box(u, 2.14, 0.025, 0.3, 4.16, 0.11, ink);
    for (let i = 0; i < 10; i++)
      base.panel(u, 0.36 + i * 0.39, 0.09, 0.14, 0.26, i < 7 ? amber : zinc, 'steel');
  }
}

// Land behind the two seawalls, with a clear channel on each side.
function quays(g, { width: w, depth: d }, apron, tint) {
  for (const x of [-apron / 2, w + apron / 2]) g.box(x, -0.55, d / 2, apron, 1.1, d, tint, 'stone');
  for (const z of [-8, d + 8]) g.box(w / 2, -0.55, z, w + 2 * apron, 1.1, 16, tint, 'stone');
}

// A flared hull lofted between stations, from square stern to fine bow.
function hull(g, f, length, width, deck, paint, trim) {
  const stations = [
    [-0.5, 0.4],
    [-0.42, 0.5],
    [0.25, 0.5],
    [0.4, 0.37],
    [0.5, 0.025],
  ];
  const at = (i, side, top) => {
    const [u, v] = stations[i];
    return f.point(length * u * (top ? 1 : 0.87), top ? deck : -1.3, width * v * side * (top ? 1 : 0.65));
  };
  for (let i = 1; i < stations.length; i++) {
    g.quad(at(i - 1, 1, true), at(i, 1, true), at(i, -1, true), at(i - 1, -1, true), zinc, 'distant');
    for (const side of [-1, 1]) {
      const a = at(i - 1, side, true),
        b = at(i, side, true);
      g.quad(at(i - 1, side, false), at(i, side, false), b, a, paint, 'steel', [0, 0, length / 8, 1]);
      beam(g, a, b, 0.12, trim);
    }
  }
  for (const i of [0, stations.length - 1])
    g.quad(at(i, -1, false), at(i, 1, false), at(i, 1, true), at(i, -1, true), paint, 'steel');
}

// Sunfall: a pair of spoked rims over the pier. Cabins hang vertically
// from their pivots instead of following the angle of each spoke.
function observationWheel(g) {
  const f = frame(g, -4.3, -24.5, 0.34);
  const radius = 12.4,
    center = 25.2,
    n = 40;
  f.box(0, 4.3, 0, 22.8, 10.8, 9.45, 0x3f8399, 'distant');
  f.box(0, 9.6, 0, 23, 0.48, 9.8, ivory, 'distant');
  f.sign(0, 8, 4.84, 9.15, 'SUNFALL', '#18384a', '#ff9181');
  const rim = (i, r, v) => f.point(Math.cos((i * tau) / n) * r, center + Math.sin((i * tau) / n) * r, v);
  for (const side of [-1, 1]) {
    const v = side * 0.99;
    for (const u of [-7, 7])
      beam(g, f.point(u, 9.7, v * 3), f.point(0, center, v * 2), 0.63, ivory, 'distant');
    for (let i = 0; i < n; i++) {
      beam(g, rim(i, radius, v), rim(i + 1, radius, v), 0.23, ivory, 'distant');
      beam(g, rim(i, radius - 1, v), rim(i + 1, radius - 1, v), 0.12, coral, 'distant');
      beam(g, rim(i, radius - (i % 2), v), rim(i + 1, radius - 1 + (i % 2), v), 0.088, ivory, 'distant');
      if (i % 2) continue;
      beam(g, f.point(0, center, v), rim(i, radius, v), 0.088, ivory, 'distant');
      beam(g, rim(i, radius, v), rim(i + 2, radius * 0.41, v), 0.054, zinc, 'distant');
    }
  }
  for (let i = 0; i < n; i += 2) {
    const u = Math.cos((i * tau) / n) * radius,
      y = center + Math.sin((i * tau) / n) * radius;
    const paint = i % 4 ? 0x07bbb4 : 0xf45450;
    f.box(u, y, 0, 0.21, 0.21, 2.21, iron, 'distant');
    f.box(u, y - 0.28, 0, 0.23, 0.61, 0.24, iron, 'distant');
    f.box(u, y - 0.55, 0, 1.64, 0.23, 1.59, paint, 'distant');
    f.box(u, y - 1.04, 0, 1.47, 0.84, 1.47, 0x385375, 'glass');
    f.box(u, y - 1.64, 0, 1.62, 0.41, 1.53, paint, 'distant');
    f.box(u, y, 1.1, 0.25, 0.25, 0.19, 0xffd05c, 'light');
  }
  beam(g, f.point(0, center, -2.55), f.point(0, center, 2.55), 2.76, coral, 'distant', 'cylinder');
  beam(g, f.point(0, center, 2.54), f.point(0, center, 2.76), 1.95, 0xffc433, 'light', 'cylinder');
}

function yacht(g, x, z, yaw, paint, sailing) {
  const f = frame(g, x, z, yaw);
  hull(g, f, 16.4, 4.72, 0.86, ivory, paint);
  f.box(-1.65, 1.27, 0, 6.15, 0.86, 3.24, ivory);
  f.box(-1.65, 2.06, 0, 5.6, 0.75, 3.02, 0x154067, 'glass');
  f.box(-1.65, 2.49, 0, 5.9, 0.17, 3.37, ivory);
  for (const v of [-1.52, 1.52]) {
    for (const u of [-3.46, -1.21, 0.15]) f.box(u, 2.05, v, 0.11, 0.79, 0.09, ivory);
    rail(f, -6.76, 4.11, 0.88, v * 1.4, ivory);
  }
  const top = f.point(1.61, 16.2);
  beam(g, f.point(1.61, 0.85), top, 0.13, ivory);
  for (const u of [-7.3, 7.56]) beam(g, f.point(u, 0.85), top, 0.035, iron);
  f.box(1.61, 10.58, 0, 0.1, 0.1, 2.3, ivory);
  f.box(-2.17, 3.35, 0, 7.66, 0.13, 0.19, zinc);
  if (!sailing) {
    f.box(-2.17, 3.61, 0, 7.43, 0.48, 0.51, paint);
    for (let i = -5; i <= 1; i++) f.box(i, 3.61, 0, 0.11, 0.52, 0.55, ivory);
    return;
  }
  // Broad and narrow sails with a curved leech and two coloured seams.
  for (const side of [-1, 1]) {
    const sail = (i, outer) => {
      const t = i / 9;
      const width = (side < 0 ? 7.4 : 4.92) * (1 - t) + 0.09;
      return f.point(1.61 + side * outer * width, 3.4 + t * 11.7, outer * Math.sin(t * Math.PI) * 0.8);
    };
    for (let i = 0; i < 9; i++) {
      const tint = i === 6 || i === 8 ? paint : ivory;
      g.quad(sail(i, 0), sail(i, 1), sail(i + 1, 1), sail(i + 1, 0), tint, 'stucco');
    }
  }
}

// Fix a festoon to the roof at each end. The same curve places the wire,
// sockets, bulbs and folded pennants, including over the sloping promenade.
function festoon(g, [x, y, z], [endX, endY, endZ], sag) {
  const length = Math.hypot(endX - x, endZ - z);
  const f = frame(g, x, z, Math.atan2(z - endZ, endX - x));
  for (const [u, h] of [
    [0, y],
    [length, endY],
  ]) {
    f.box(u, h - 0.77, 0, 0.096, 1.75, 0.096, 0x186476);
    f.box(u, h + 0.12, 0, 0.155, 0.15, 0.155, 0xb07840);
  }
  const n = Math.round(length / 0.71);
  const line = (t, drop = 0, v = 0) =>
    f.point(t * length, y + (endY - y) * t - 4 * sag * t * (1 - t) - drop, v);
  const fabric = [0xf25335, ivory, 0x179590, 0xffad27, 0xce3c6e];
  for (let i = 0; i < n; i++) {
    beam(g, line(i / n), line((i + 1) / n), 0.03, ink);
    if (i === 0 || i === n - 1) continue;
    const t = (i + 0.5) / n;
    if (i % 2) {
      const [u, h, v] = line(t);
      g.instance('steel', 'box', iron, u, h - 0.075, v, 0.074, 0.17, 0.074);
      g.instance('light', 'sphere', 0xffcd73, u, h - 0.215, v, 0.155, 0.196, 0.155);
    } else {
      const tilt = 0.09 + g.rand() * 0.18;
      g.quad(
        line(t, 0.51, tilt),
        line(t + 0.05 / n, 0.51, tilt),
        line(t + 0.39 / n),
        line(t - 0.36 / n),
        fabric[i % fabric.length],
        'stucco',
      );
    }
  }
}

function flowerBox(g, f, u, y, v) {
  f.box(u, y, v, 1.98, 0.24, 0.38, 0xbe603c, 'stucco');
  f.box(u, y + 0.09, v, 2.02, 0.07, 0.41, 0xf5c690, 'stucco');
  for (let i = -4; i <= 4; i++) {
    const x = u + i * 0.22;
    const drop = 0.17 + g.rand() * 0.65;
    const tint = i % 2 ? 0x59742d : 0x3e712d;
    g.instance('leaf', 'sphere', tint, ...f.point(x, y + 0.13, v + 0.06), 0.43, 0.33, 0.48);
    // Pairs of leaves trail over the edge, with scattered bracts on top.
    for (let k = 0; k < 7; k++) {
      const h = y + 0.18 - (k * drop) / 7;
      const p = (a, b, c) => f.point(x + a, h + b, v + 0.25 + c);
      for (const side of [-1, 1]) {
        const w = (0.13 - 0.011 * k) * side;
        g.quad(p(0, 0, 0), p(w, 0.02, 0.02), p(w * 1.25, -0.08, 0.08), p(0, -0.13, 0), tint, 'leaf');
      }
      if (k < 3 || g.rand() > 0.72) {
        g.quad(
          p(-0.09, 0, 0.1),
          p(0.01, -0.07, 0.12),
          p(0.08, 0.05, 0.09),
          p(-0.04, 0.11, 0.01),
          k % 2 ? 0xcc2350 : 0xff5686,
          'leaf',
        );
      }
    }
  }
}

function beachClub(g, x, z, name, paint) {
  const f = frame(g, x, z, x < 0 ? tau / 4 : -tau / 4);
  f.box(0, 0.18, 0, 8.24, 0.36, 3.87, 0xba895f, 'wood');
  f.box(0, 1.82, -1.52, 7.9, 3.04, 0.21, paint, 'stucco');
  f.box(0, 0.86, 1.06, 7.45, 1.01, 0.61, paint, 'stucco');
  f.box(0, 1.42, 1.06, 7.55, 0.12, 0.75, ivory, 'wood');
  for (const y of [1.61, 2.14]) {
    f.box(0, y, -1.21, 6.8, 0.09, 0.51, ivory, 'wood');
    for (let u = -3.1; u < 3.1; u += 0.3) {
      if (g.rand() < 0.24) continue;
      const h = 0.17 + g.rand() * 0.21;
      f.box(u, y + h / 2 + 0.04, -1.19, 0.15, h, 0.16, g.rand() > 0.5 ? 0x468479 : amber, 'glass');
    }
  }
  for (const v of [-1.48, 1.48]) {
    for (const u of [-3.86, 3.86]) f.box(u, 1.89, v, 0.21, 3.13, 0.21, 0xe7b47c, 'wood');
    f.box(0, 3.38, v, 8.31, 0.31, 0.29, 0xe2a665, 'wood');
  }
  for (let i = -9; i <= 9; i++) {
    f.box(i * 0.44, 3.57, 0, 0.3, 0.14, 3.93, ivory, 'wood');
    f.box(i * 0.44, 3.27, 1.83, 0.44, 0.45, 0.09, i % 2 ? ivory : paint, 'stucco');
    f.box(i * 0.44, 3.45, 1.67, 0.44, 0.11, 0.4, i % 2 ? ivory : paint, 'stucco');
  }
  for (const u of [-2.64, 0, 2.64]) {
    f.box(u, 3.19, 0.56, 0.05, 0.64, 0.05, iron);
    g.instance('light', 'sphere', 0xffb667, ...f.point(u, 2.76, 0.56), 0.39, 0.39, 0.39);
  }
  f.sign(0, 3.15, 1.96, 3.37, name, '#113742', '#ffefc1');
  flowerBox(g, f, -2.86, 3.69, 1.65);
  flowerBox(g, f, 2.86, 3.69, 1.65);
}

function parasol(g, x, z, paint) {
  const f = frame(g, x, z);
  f.box(0, 1.56, 0, 0.091, 3.12, 0.091, ivory, 'wood');
  const canopy = (i, r, y) => f.point(Math.cos((i * tau) / 12) * r, y, Math.sin((i * tau) / 12) * r);
  for (let i = 0; i < 12; i++) {
    const tint = i % 2 ? paint : ivory;
    const a = canopy(i, 1.86, 2.47),
      b = canopy(i + 1, 1.86, 2.47);
    g.quad(a, b, canopy(i + 1, 0.05, 3.09), canopy(i, 0.05, 3.09), tint, 'stucco');
    g.quad(a, b, canopy(i + 1, 1.86, 2.27), canopy(i, 1.86, 2.27), tint, 'stucco');
  }
  g.instance('wood', 'cylinder', 0x88542c, x, 1.03, z, 1.45, 0.13, 1.45);
}

function promenadeLamp(g, x, z) {
  const f = frame(g, x, z);
  f.box(0, 2.11, 0, 0.11, 2.16, 0.11, 0x1f4849);
  f.box(0, 1.31, 0, 0.22, 0.54, 0.22, iron);
  f.box(0, 3.41, 0, 0.32, 0.5, 0.32, 0xffda8f, 'light');
  for (const h of [3.15, 3.68]) f.box(0, h, 0, 0.44, 0.08, 0.44, iron);
  for (const u of [-0.165, 0.165])
    for (const v of [-0.165, 0.165]) f.box(u, 3.41, v, 0.041, 0.56, 0.041, 0x205658);
  g.instance('steel', 'cone', 0x205658, x, 3.86, z, 0.66, 0.39, 0.66);
}

function sunfall(g, map) {
  quays(g, map, 8.5, 0xeacead);
  observationWheel(g);
  frame(g, 28, -25).sign(-0.72, 34.6, 5.33, 7.1, 'MIRASOL', '#1e3753', '#ff8371');
  yacht(g, -14, 12.4, tau / 4, 0xe05338, false);
  yacht(g, -13, 41.6, 1.68, 0x218baf, true);
  yacht(g, 58.5, 35.7, -tau / 4, 0xe85e39, true);
  yacht(g, 58.9, 9.4, -1.5, 0x266597, false);
  festoon(g, [17.6, 6.15, 36.8], [35.2, 10.04, 30.1], 1.73);
  festoon(g, [6.7, 6.1, 8.5], [18.2, 8.74, 2.9], 1.29);
  festoon(g, [23.7, 8.77, 3.4], [32.1, 6.35, 9.7], 1.13);
  beachClub(g, -6.27, 17.5, 'LIDO', 0x1b9d9b);
  beachClub(g, 50.27, 35.2, 'LIMÓN', 0xe16539);
  for (const z of [5, 31, 36, 49]) parasol(g, -6, z, z > 31 ? 0x2694ab : coral);
  for (const z of [4, 19, 24, 45]) parasol(g, 50, z, z > 19 ? 0xf5ad37 : 0x199782);
  for (const z of [4, 20, 32, 40]) promenadeLamp(g, -0.34, z);
  for (const z of [6, 18, 34, 46]) promenadeLamp(g, 44.34, z);
  const market = frame(g, map.shop.x, map.shop.z + map.shop.d / 2);
  for (const u of [-4.1, -1.25]) flowerBox(g, market, u, map.shop.h - 0.23, 0.18);
  flowerBox(g, frame(g, 39, 31), 1.95, 4.71, 1.07);
  flowerBox(g, frame(g, 21, 20.5), -2.17, 4.71, 1.07);
  flowerBox(g, frame(g, 35, 39, Math.PI), 2.12, 4.71, 1.07);
}

// Keep the whole backdrop in the world's shared batches and material atlas.
export function dressSite(map, g) {
  for (const tower of skylines[map.id]) highRise(g, map, tower);
  if (map.id === 'blackridge') blackridge(g);
  if (map.id === 'sunfall') sunfall(g, map);
}
