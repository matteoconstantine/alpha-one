// Offline only. From the repo root: node scripts/bake-surfaces.mjs [--check] [asphalt panel ...]
// --check compares bytes without writing; use the same browser version for an exact match.
// Use the project's Playwright Chromium or set CHROME_BIN to a local browser.
// Units are texels, including relief. Color is sRGB; normal (+Y) and ORM are data.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const size = 1024;
const mask = size - 1;
const field = () => new Float32Array(size * size);
const pixel = (x, y) => (x & mask) + size * (y & mask);
const tau = Math.PI * 2;
const frac = (t) => t - Math.floor(t);
const clamp = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, t) => a + (b - a) * t;
const fade = (t) => t * t * (3 - 2 * t);
const smooth = (a, b, x) => fade(clamp((x - a) / (b - a)));
const bell = (x) => Math.exp(-x * x);

function each(fn) {
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) fn(x, y, i);
  }
}

function random(seed) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

// Wrap the lattice itself, not the finished image. This also allows continuous
// distortion across a tile boundary and independently stretched octaves.
const rand = random(0xa23e51);
const table = Float32Array.from({ length: 65536 }, rand);
const gx = table.map((v) => Math.cos(tau * v));
const gy = table.map((v) => Math.sin(tau * v));
function noise(x, y, nx, ny = nx) {
  const u = frac(x / size + 0.37 / nx) * nx;
  const v = frac(y / size + 0.63 / ny) * ny;
  const col = u | 0,
    row = v | 0;
  const s = u - col,
    t = v - row;
  const key = col * 73 + row * 9521 + nx * 29 + ny * 1789;
  const dx = (col + 1 === nx ? 1 - nx : 1) * 73;
  const dy = (row + 1 === ny ? 1 - ny : 1) * 9521;
  const a = key & 65535,
    b = (key + dx) & 65535;
  const c = (key + dy) & 65535,
    d = (key + dx + dy) & 65535;
  return (
    2 *
    mix(
      mix(gx[a] * s + gy[a] * t, gx[b] * (s - 1) + gy[b] * t, fade(s)),
      mix(gx[c] * s + gy[c] * (t - 1), gx[d] * (s - 1) + gy[d] * (t - 1), fade(s)),
      fade(t),
    )
  );
}

function cloud(x, y, nx, ny = nx) {
  return (
    noise(x, y, nx, ny) +
    0.6 * noise(x, y, nx * 2, ny * 2) +
    0.35 * noise(x, y, nx * 4, ny * 4) +
    0.2 * noise(x, y, nx * 8, ny * 8)
  );
}

// Distance to a seed and to the bisector with its nearest neighbor. The
// stable per-cell value gives each stone its own color, wear and profile.
function cell(x, y, count) {
  const u = frac(x / size) * count,
    v = frac(y / size) * count;
  let first = 10,
    second = 10,
    value;
  for (let j = (v | 0) - 1; j <= (v | 0) + 1; j++) {
    for (let k = (u | 0) - 1; k <= (u | 0) + 1; k++) {
      const key = ((k + count) % count) * 3571 + ((j + count) % count) * 179;
      const dx = u - k - 0.06 - 0.88 * table[key & 65535];
      const dy = v - j - 0.06 - 0.88 * table[(key + 1) & 65535];
      const r = dx * dx + dy * dy;
      if (r < first) {
        second = first;
        first = r;
        value = table[(key + 2) & 65535];
      } else if (r < second) second = r;
    }
  }
  return { radius: Math.sqrt(first), gap: second - first, value };
}

// Wrapped masks for pinholes, contact abrasion and fractures. Subpixel
// coverage keeps narrow marks visible without single-pixel stair steps.
function dab(layer, cx, cy, r, strength) {
  for (let y = Math.floor(cy - r); y <= cy + r + 0.5; y++) {
    for (let x = Math.floor(cx - r); x <= cx + r + 0.5; x++) {
      const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
      const i = pixel(x, y);
      layer[i] = Math.max(layer[i], strength * smooth(r + 0.5, r * 0.25, d));
    }
  }
}

function pits(rng, count, radius) {
  const out = field();
  for (let i = 0; i < count; i++) {
    dab(out, rng() * size, rng() * size, 0.5 + radius * rng() ** 8, 0.4 + 0.6 * rng());
  }
  return out;
}

function scores(rng, count, angle, spread, reach, width) {
  const out = field();
  for (let j = 0; j < count; j++) {
    const x = size * rng(),
      y = size * rng();
    const a = angle + spread * (rng() - 0.5);
    const length = 7 + reach * rng() ** 2,
      bow = (rng() - 0.5) * length * 0.1;
    const n = 1 + Math.floor(5 * rng() ** 4);
    for (let k = 0; k < n; k++) {
      const dx = Math.cos(a + k * 0.005),
        dy = Math.sin(a + k * 0.005);
      const offset = k * rng() * 4,
        r = 0.25 + width * rng() ** 2;
      const intensity = 0.3 + 0.7 * rng(),
        end = length * (0.45 + 0.55 * rng());
      for (let d = 0; d < end; d += 0.55) {
        const t = Math.sin((Math.PI * d) / end);
        const h = offset + bow * t;
        dab(out, x + d * dx + h * dy, y + d * dy - h * dx, r * t, intensity);
      }
    }
  }
  return out;
}

function fractures(rng, count, reach, width) {
  const out = field();
  function branch(x, y, bearing, length, radius, depth) {
    let a = bearing;
    for (let d = 0; d < length;) {
      const step = 1 + 5 * rng();
      if (rng() < 0.12) bearing += rng() - 0.5;
      a = mix(a, bearing, 0.34) + (rng() - 0.5) * 1.45;
      const r = radius * (0.6 + rng() * 0.55) * smooth(1, 0.55, d / length);
      const dx = Math.cos(a),
        dy = Math.sin(a);
      for (let t = 0; t < step; t += 0.5) dab(out, x + dx * t, y + dy * t, r, 1);
      x += step * dx;
      y += step * dy;
      d += step;
      if (depth && rng() < 0.055) {
        branch(x, y, a + (rng() < 0.5 ? 1.2 : -1.2), length * (0.12 + rng() * 0.26), r * 0.52, depth - 1);
      }
    }
  }
  for (let j = 0; j < count; j++) {
    const x = rng() * size,
      y = rng() * size,
      a = rng() * tau;
    const r = width * (0.38 + 0.62 * rng());
    for (let k = 0; k < 2; k++) branch(x, y, a + k * Math.PI, reach * (0.25 + rng()), r, 2);
  }
  return out;
}

function blur(layer, radius) {
  const temp = field(),
    out = field();
  function pass(src, dest, at) {
    for (let y = 0; y < size; y++) {
      let sum = 0;
      for (let x = -radius; x <= radius; x++) sum += src[at(x, y)];
      for (let x = 0; x < size; x++) {
        dest[at(x, y)] = sum / (2 * radius + 1);
        sum += src[at(x + radius + 1, y)] - src[at(x - radius, y)];
      }
    }
  }
  pass(layer, temp, pixel);
  pass(temp, out, (x, y) => pixel(y, x));
  return out;
}

// Gravity carries pigment from its actual source. Prime the column with a
// full revolution so stains that run off the bottom continue at the top.
function runoff(source, length) {
  const out = field();
  for (let x = 0; x < size; x++) {
    const decay = Math.exp(-1 / (length * (1 + 0.53 * noise(x, 0, 136, 3))));
    let flow = 0;
    for (let y = 0; y < size * 2; y++) {
      const i = pixel(x, y);
      flow = out[i] = Math.max(flow * decay, source[i]);
    }
  }
  return out;
}

// 4 m. Broken aggregate pressed into bitumen, with moisture retained in
// depressions. Larger standing water belongs to the ground shader.
function asphalt(put) {
  const rng = random(21508);
  const crack = fractures(rng, 4, 515, 2.4);
  const crumbling = blur(crack, 4),
    damp = blur(crack, 20);
  const grit = pits(rng, 29000, 1.8);
  each((x, y, i) => {
    const u = x + 17 * cloud(x, y, 9),
      v = y + 17 * cloud(x, y, 8);
    const age = cloud(u, v, 4),
      sand = cloud(u, v, 28);
    const grain = noise(x, y, 387) + rng() - 0.5;
    const sx = x + 0.52 * noise(x, y, 253) + 0.9 * noise(x, y, 81);
    const sy = y + 0.48 * noise(y, x, 312) + 0.8 * noise(y, x, 95);
    const chip = cell(sx, sy, 242),
      rock = cell(sx, sy, 108);
    const fines = smooth(0, 0.21, chip.gap) * smooth(0.63, 0.22, chip.radius);
    const gravel =
      smooth(0, 0.14, rock.gap) *
      smooth(0.52, 0.21, rock.radius) *
      smooth(0.58, 0.81, rock.value + sand * 0.13);
    const edge = clamp(crumbling[i] * 1.9);
    const split = clamp(crack[i] + edge * (grain * 0.5 + sand * 0.35));
    const wet = smooth(-0.14, 0.91, cloud(u, v, 3, 6) + damp[i] * 3.8 + edge + 0.24 * sand);
    const pebbles = mix(fines * (chip.value ** 2 + 0.2), rock.value, gravel);
    const h =
      0.38 * sand +
      0.26 * grain +
      0.28 * fines +
      0.63 * pebbles +
      grit[i] * 0.59 -
      2.75 * split -
      0.62 * edge;
    const tone =
      (79 + 16 * age + 9 * sand + 15 * grain + 44 * pebbles + 56 * grit[i] - 11 * (1 - fines) - 13 * edge) *
      (1 - 0.22 * wet) *
      (1 - 0.68 * split);
    const warmth = 3 * sand + 3 * age + (chip.value - 0.5) * 8;
    const rough = 0.86 - wet * 0.35 - pebbles * 0.11 + grain * 0.09 - split * 0.09;
    put(i, h, tone + warmth, tone + 1, tone + 3 - warmth, rough);
  });
}

// 3 m. Cast-in-place concrete. Tapered form ties are recessed into the
// face; a few expose iron, while the rest retain their cement plugs.
function panel(put) {
  const rng = random(0xbded145);
  const bubbles = pits(rng, 18500, 3.3),
    crack = fractures(rng, 5, 169, 0.9);
  const bolts = field(),
    iron = field();
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 4; x++) {
      const u = 71 + ((x + 0.5) * size) / 4 + 5 * rng();
      const v = 39 + ((y + 0.5) * size) / 6 + 5 * rng();
      const open = rng() < 0.4;
      dab(bolts, u, v, 7.7 + rng(), open ? 1 : 0.74);
      if (open) dab(iron, u, v, 4 + rng() * 4, 0.35 + rng() * 0.65);
    }
  }
  const rust = runoff(iron, 68),
    bleed = blur(rust, 8),
    lime = runoff(bolts, 47);
  each((x, y, i) => {
    const u = x + cloud(x, y, 13) * 10,
      v = y + cloud(y, x, 11) * 10;
    const clouding = cloud(u, v, 6, 8),
      stones = cloud(u, v, 43);
    const flow = cloud(x, y, 49, 6),
      fibers = noise(x, y, 265, 9);
    const grain = noise(x, y, 351) + rng() - 0.5;
    const fx = ((x - 73 + noise(x, y, 7) * 0.68 + grain * 0.38) * 2) / size;
    const fy = ((y - 42 + noise(x, y, 9) * 0.85 + grain * 0.47) * 3) / size;
    const jx = (Math.abs(frac(fx + 0.5) - 0.5) * size) / 2;
    const jy = (Math.abs(frac(fy + 0.5) - 0.5) * size) / 3;
    const joint = Math.min(jx, jy) + 0.65 * stones;
    const seam = smooth(2.6, 0, joint);
    const flash = bell((joint - 3) / 1.85) * clamp(0.64 - stones);
    const board = table[20 + (Math.floor(fx) & 1) + 2 * ((Math.floor(fy) + 3) % 3)] - 0.5;
    const batten = Math.abs(frac(8 * fx + board) - 0.5);
    const print = smooth(0.023, 0, batten) * smooth(-0.7, 0.4, flow);
    const pore = bubbles[i] * smooth(-1.18, 0.26, stones + clouding * 0.43);
    const ring = bell((bolts[i] - 0.35) / 0.16);
    const socket = smooth(0.33, 0.86, bolts[i] + grain * 0.06);
    const tie = smooth(0.87, 1, bolts[i]);
    const weep = clamp(0.86 + 0.48 * flow + fibers * 0.68 + grain * 0.29);
    const drip = pixel(x + Math.round(1.7 * flow + 0.5 * stones), y);
    const stain = clamp((rust[drip] * 0.91 + bleed[i] * 1.63) * weep);
    const salt = smooth(0.17, 0.76, clouding + flow * 0.32 + stones * 0.41);
    const h =
      0.3 * clouding +
      0.17 * stones +
      0.19 * grain +
      0.08 * fibers +
      0.38 * board +
      flash * 0.64 -
      2.1 * seam -
      1.4 * pore -
      0.34 * print -
      0.81 * crack[i] +
      0.31 * ring -
      2.65 * socket -
      2.6 * tie;
    const tone =
      198 +
      24 * board +
      11 * clouding +
      11 * stones +
      11 * grain +
      12 * salt +
      5 * fibers -
      12 * flow -
      13 * print -
      lime[drip] * 18 -
      59 * pore -
      56 * seam +
      10 * flash -
      12 * bell(joint / 13) -
      55 * crack[i] +
      14 * ring -
      38 * socket -
      75 * tie;
    const rough = 0.83 + 0.044 * stones + 0.07 * grain - 0.11 * stain + 0.09 * pore;
    put(i, h, tone + 3 - 36 * stain, tone - 87 * stain, tone - 5 - 121 * stain, rough);
  });
}

// 3 m. Rolled trapezoidal flutes with rounded bends. Wear concentrates at
// the bends; exposed substrate feeds the streaks further down each flute.
function sheet(put) {
  const rng = random(469311);
  const gouges = scores(rng, 106, 0, 1.4, 215, 1.75);
  const flecks = pits(rng, 5100, 3.8);
  const profile = field(),
    wear = field(),
    oxide = field(),
    source = field();
  const rounded = (x) => (Math.sqrt(x * x + 2.25) + x) * 0.5;
  each((x, y, i) => {
    const ripple = cloud(x, y, 11, 7);
    const d = (Math.abs(frac((x * 12) / size + 0.27) - 0.5) * size) / 12 + ripple * 0.47;
    profile[i] = (rounded(d - 13) - rounded(d - 28)) / 15;
    const fold = bell((d - 28) / 2.75) + 0.55 * bell((d - 13) / 2.2);
    const u = x + 3 * cloud(x, y, 41),
      v = y + 4 * cloud(y, x, 44);
    oxide[i] = cloud(u, v, 14, 9) + 0.62 * cloud(u, v, 55, 39);
    wear[i] = oxide[i] + fold * 1.26 + gouges[i] * 2.28 + 1.95 * flecks[i] + 0.35 * (rng() - 0.5);
    source[i] = smooth(1.36, 2.09, wear[i]) * smooth(-0.2, 1.4, oxide[i]);
  });
  const rust = runoff(source, 67),
    wide = blur(rust, 4);
  each((x, y, i) => {
    const slope = profile[i],
      damage = wear[i];
    const runs = cloud(x, y, 53, 4),
      peel = noise(x, y, 315) + rng() - 0.5;
    const streak = noise(x, y, 287, 5);
    const drip = pixel(x + Math.round(1.24 * runs), y);
    const film = clamp((rust[drip] * 0.63 + wide[i] * 0.69) * (0.84 + 0.46 * streak + 0.29 * runs));
    const primer = smooth(1.12, 1.48, damage);
    const chip = smooth(1.45, 1.69, damage);
    const lift = primer * (1 - chip);
    const oxidized = smooth(0.39, 1.34, oxide[i] + peel * 0.46);
    const pigment = 111 + 45 * peel + 30 * runs;
    const paint =
      224 +
      10 * runs +
      6 * streak +
      6 * peel +
      5 * noise(x, y, 5) -
      18 * (1 - slope) -
      46 * lift -
      34 * gouges[i];
    const iron = 69 + 19 * peel + 15 * gouges[i];
    const r = mix(paint - film * 60, mix(iron, pigment, oxidized), chip);
    const g = mix(paint - 1 - film * 106, mix(iron, pigment * 0.51, oxidized), chip);
    const b = mix(paint - 4 - film * 146, mix(iron - 3, pigment * 0.25, oxidized), chip);
    const h =
      slope * 12 +
      0.68 * cloud(x, y, 6) +
      0.086 * peel +
      lift * 0.43 -
      0.67 * chip +
      chip * oxidized * (0.41 + peel * 0.54) -
      0.34 * gouges[i];
    const rough = mix(0.54 + 0.09 * runs + 0.06 * peel + 0.12 * film, 0.35 + oxidized * 0.5, chip);
    put(i, h, r, g, b, rough, chip * (1 - oxidized));
  });
}

// 3 m. The leading edge of a trowel leaves broken arcs in the lime coat.
function stucco(put) {
  const rng = random(0x66d4743);
  const ridges = field(),
    bubbles = pits(rng, 62000, 1.8);
  const crack = fractures(rng, 4, 365, 0.74);
  for (let j = 0; j < 63; j++) {
    const x = size * rng(),
      y = size * rng(),
      radius = 110 + 220 * rng();
    const angle = rng() * tau,
      arc = 0.33 + rng() * 1.6;
    for (let k = 0; k < 3; k++) {
      const r = radius + k * rng() * 8,
        width = 1 + 4 * rng();
      for (let t = 0; t < 1; t += 0.004) {
        const a = angle + arc * t;
        dab(ridges, x + r * Math.cos(a), y + r * Math.sin(a), width, Math.sin(t * Math.PI));
      }
    }
  }
  each((x, y, i) => {
    const u = x + cloud(x, y, 11) * 14,
      v = y + cloud(y, x, 13) * 14;
    const chalk = cloud(u, v, 7, 5),
      sand = cloud(x, y, 59);
    const grain = noise(x, y, 413) + rng() - 0.5;
    const lime = cloud(u, v, 23) + sand * 0.74;
    const flake = smooth(-0.79, -0.53, lime + 0.35 * grain);
    const skim = ridges[i] * smooth(-0.44, 0.45, lime + 0.36 * grain);
    const pores = bubbles[i] * smooth(-0.5, 0.6, sand + chalk);
    const fissure = crack[i] * clamp(0.88 - 0.3 * grain);
    const h = 0.33 * lime + 0.43 * flake + 0.29 * grain + 0.63 * skim - 0.92 * pores - 1.24 * fissure;
    const tone =
      211 + chalk * 12 + sand * 7 + 10 * grain + 6 * skim - 15 * (1 - flake) - 32 * pores - fissure * 78;
    put(i, h, tone + 11, tone + 2, tone - 11 - (1 - flake) * 8, 0.87 + 0.074 * grain + 0.04 * sand);
  });
}

// 1 m. Longitudinal brushing, cross-grain scuffs and the raised lip of
// individual scores breaking through the satin finish.
function steel(put) {
  const rng = random(1986417);
  const scratches = scores(rng, 405, 0, Math.PI, 157, 0.76);
  const scuff = scores(rng, 754, 0.15, 0.55, 62, 0.4);
  const lip = blur(scratches, 1),
    flecks = pits(rng, 3800, 1.4);
  each((x, y, i) => {
    const v = y + 0.76 * noise(x, y, 5, 16);
    const brush = noise(x, v, 8, 451) + 0.71 * noise(x, v, 23, 598) + 0.64 * noise(x, v, 9, 233);
    const lines = noise(x, v, 4, 73);
    const patina = cloud(x + 17 * cloud(x, y, 12), y, 7, 9);
    const rub = smooth(0.15, 1.24, patina + cloud(x, y, 9, 35) * 0.6);
    const speck = flecks[i] * clamp(patina + 0.49);
    const score = clamp(scratches[i] + scuff[i] * 0.78);
    const burr = Math.max(0, lip[i] - scratches[i] * 0.5);
    const grain = rng() - 0.5;
    const h = 0.106 * brush + 0.057 * lines + 0.061 * grain - 0.69 * score + 0.57 * burr - 0.35 * speck;
    const tone =
      202 +
      brush * 15 +
      grain * 12 +
      lines * 7 +
      11 * patina -
      rub * 15 -
      speck * 76 +
      64 * burr -
      46 * score;
    const rough = 0.42 + 0.078 * brush + 0.043 * lines - 0.14 * rub - 0.19 * score + 0.31 * speck;
    put(i, h, tone - 3, tone + 1, tone + 5, Math.max(0.17, rough), 0.94 - 0.56 * speck - 0.12 * rub);
  });
}

// 2 m. Eight vertical planks cut through different parts of the growth
// rings. Knots bend the surrounding grain as well as interrupting it.
function wood(put) {
  const rng = random(0x45d866);
  const checks = scores(rng, 310, Math.PI / 2, 0.026, 275, 1.32);
  const boards = Array.from({ length: 8 }, () => ({
    pith: (rng() - 0.5) * 172,
    depth: 25 + rng() * 83,
    tone: rng() - 0.5,
    period: 3.4 + 2.9 * rng(),
    knots: Array.from({ length: 1 + Math.floor(rng() * 3) }, () => ({
      x: rng() * 87 - 43,
      y: rng() * size,
      r: 4 + rng() * 11,
      skew: rng() - 0.5,
    })),
  }));
  each((x, y, i) => {
    const grain = noise(x, y, 395) + rng() - 0.5;
    const warp = 1.17 * noise(x, y, 19, 4) + 0.52 * noise(x, y, 65, 22);
    const u = ((x + 23 + warp + grain * 0.33) * 8) / size;
    const board = boards[Math.floor(u) & 7];
    const local = ((frac(u) - 0.5) * size) / 8;
    const edge = size / 16 - Math.abs(local);
    let bend = 0,
      knot = 0,
      resin = 0;
    for (const k of board.knots) {
      const dy = ((frac((y - k.y) / size + 0.5) - 0.5) * size) / 1.48;
      const dx = local - k.x + k.skew * dy;
      const d = Math.sqrt(dx * dx + dy * dy) / k.r;
      bend -= dx * bell(d / 2.35) * 0.94;
      const ring = d + 0.036 * grain + 0.12 * noise(x, y, 82);
      knot += smooth(1.08, 0.89, ring) * (0.76 + 0.22 * Math.cos(ring * (16 + k.r)));
      resin += bell((ring - 1.08) / 0.082) + bell(ring / 0.36);
    }
    const drift = cloud(x, y, 8, 2) * 5.8 + cloud(x, y, 31, 5) * 1.35;
    const along = x + drift + bend;
    const cut = local + board.pith + drift + bend;
    const z = board.depth + 10 * cloud(x, y, 3, 2);
    const phase = Math.sqrt(cut * cut + z * z) / board.period + 0.18 * noise(along, y, 69, 5);
    const latewood = smooth(0.34, 0.98, Math.cos(tau * phase));
    const fiber = noise(along, y, 347, 11) + noise(along, y, 176, 19) * 0.63;
    const saw = noise(x, y, 11, 270) * 0.46 + grain;
    const gray = smooth(-0.45, 0.78, cloud(along, y, 27, 5) + grain * 0.24);
    const split = checks[pixel(Math.round(x + 0.51 * warp), y)];
    const joint = smooth(2.2, 0.44, edge);
    const shoulder = bell((edge - 3.4) / 1.4);
    const h =
      board.tone * 1.4 +
      0.17 * fiber +
      0.14 * saw +
      0.21 * latewood -
      0.56 * knot -
      0.39 * resin -
      3.7 * joint -
      0.7 * bell(edge / 4.8) -
      1.66 * split;
    const tone =
      217 +
      31 * board.tone +
      16 * fiber +
      10 * saw -
      26 * latewood -
      61 * knot -
      58 * resin -
      11 * gray +
      12 * shoulder -
      134 * joint -
      78 * split;
    const warmth = 1 - 0.69 * gray;
    const rough = 0.74 + gray * 0.1 - 0.08 * latewood + 0.066 * saw;
    put(i, h, tone + 15 * warmth, tone - 4, tone - 10 - 28 * warmth, rough);
  });
}

// 1 m. Overlapping, opaque foliage for tintable geometry. Work along each
// blade's bent midrib so vein directions follow the taper all the way out.
function leaf(put) {
  const rng = random(0x974a35);
  each((x, y, i) => {
    const tone = 132 + noise(x, y, 70) * 21;
    put(i, 0, tone, tone, tone, 0.64);
  });
  function blade(x, y, angle, length, layer) {
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const width = length * (0.107 + rng() * 0.108);
    const bend = (rng() - 0.5) * width * 1.53;
    const tilt = rng() - 0.5,
      veins = 6 + 5 * rng();
    const light = 182 + 34 * rng() + layer * 27;
    const half = width * 1.12 + Math.abs(bend);
    const bx = Math.abs(dx) * length * 0.5 + Math.abs(dy) * half;
    const by = Math.abs(dy) * length * 0.5 + Math.abs(dx) * half;
    const cx = x + dx * length * 0.5,
      cy = y + dy * length * 0.5;
    for (let iy = Math.floor(cy - by); iy <= cy + by; iy++) {
      for (let ix = Math.floor(cx - bx); ix <= cx + bx; ix++) {
        const t = ((ix - x) * dx + (iy - y) * dy) / length;
        if (t <= 0 || t >= 1) continue;
        const arch = Math.sin(t * Math.PI);
        const lateral = (iy - y) * dx - (ix - x) * dy - bend * arch;
        const w = width * arch ** 0.84 * (1.13 - t * 0.28) + 0.37 * Math.sin(veins * tau * 2 * t);
        const distance = w - Math.abs(lateral);
        if (distance <= 0) continue;
        const side = lateral / w,
          a = Math.abs(side);
        const midrib = bell(lateral / (1.11 - t * 0.61));
        const phase = (t - (0.12 * a + 0.08 * a * a) * (1 - t * 0.52)) * veins + (side < 0 ? 0.28 : 0);
        const vein = bell((frac(phase) - 0.5) * 13) * (1 - a * 0.7);
        const rim = bell((distance - 1.15) / 0.71);
        const speck = noise(ix, iy, 264) + 0.51 * noise(ix, iy, 74);
        const h =
          0.72 +
          layer * 2.56 +
          arch * (1.56 - 1.31 * a + tilt * side) +
          0.43 * midrib +
          0.19 * vein +
          0.21 * rim +
          0.082 * speck;
        const tone =
          light + 8 * speck + 26 * midrib + 19 * vein + 13 * rim - 17 * a + 16 * tilt * side - 12 * (1 - t);
        const rough = 0.46 + 0.083 * speck + 0.064 * vein + 0.07 * rim;
        put(pixel(ix, iy), h, tone - 2, tone + 4, tone - 7, rough, 0, smooth(0, 1, distance));
      }
    }
  }
  for (let j = 0; j < 490; j++) {
    const x = rng() * size,
      y = rng() * size,
      a = tau * rng();
    for (let k = 0; k < 7; k++) {
      const angle = a + (k % 2 ? 1 : -1) * (1.38 - k * 0.17 + rng() * 0.47);
      blade(x + Math.cos(a) * k * 14, y + Math.sin(a) * k * 14, angle, 47 + rng() * 68, j / 490);
    }
  }
}

// Estimate occlusion from the steepest horizon on each of eight rays.
// Sampling at octave intervals resolves pore walls as well as broad ribs.
function occlusion(height, x, y, h) {
  let total = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      let slope = 0;
      for (let r = 1; r <= 32; r *= 2) {
        slope = Math.max(slope, (height[pixel(x + dx * r, y + dy * r)] - h) / r);
      }
      if (dx && dy) slope *= Math.SQRT1_2;
      total += slope / Math.sqrt(1 + slope * slope);
    }
  }
  return 1 - total / 8;
}

// Quantize before *lossless* WebP encoding. Lossy WebP subsamples chroma,
// which would blend normal directions and bleed roughness into metalness.
const data = (x) => Math.round(26 * clamp(x)) * (255 / 26);

// Spend most slope levels near the tangent plane. 15 x 15 combinations
// fit WebP's indexed palette, with extra precision for the satin finish.
const slopes = [0, 0.048, 0.103, 0.173, 0.268, 0.425, 0.742, 1.38];
function quantizeSlope(value, scale) {
  const mag = Math.abs(value) / scale;
  let k = 0;
  while (k < slopes.length - 1 && mag > (slopes[k] + slopes[k + 1]) / 2) k++;
  return Math.sign(value) * scale * slopes[k];
}

function bake(recipe) {
  const rgba = () => new Uint8ClampedArray(size * size * 4);
  const height = field(),
    color = rgba(),
    normal = rgba(),
    orm = rgba();
  const step = recipe === steel ? 0.45 : 1;
  recipe((i, h, r, g, b, rough, metal = 0, coverage = 1) => {
    const p = i * 4;
    height[i] = mix(height[i], h, coverage);
    color[p] = mix(color[p], r, coverage);
    color[p + 1] = mix(color[p + 1], g, coverage);
    color[p + 2] = mix(color[p + 2], b, coverage);
    orm[p + 1] = data(mix(orm[p + 1] / 255, rough, coverage));
    orm[p + 2] = data(metal);
    color[p + 3] = normal[p + 3] = orm[p + 3] = 255;
  });
  each((x, y, i) => {
    // Texture V points up, image Y points down. Differences wrap just as
    // the GPU sampler does, including across a joint at the repeat seam.
    const dx = quantizeSlope((height[pixel(x - 1, y)] - height[pixel(x + 1, y)]) / 2, step);
    const dy = quantizeSlope((height[pixel(x, y + 1)] - height[pixel(x, y - 1)]) / 2, step);
    const scale = 127.5 / Math.sqrt(1 + dx * dx + dy * dy);
    const p = i * 4;
    normal[p] = 127.5 + dx * scale;
    normal[p + 1] = 127.5 + dy * scale;
    normal[p + 2] = 127.5 + scale;
    orm[p] = data(occlusion(height, x, y, height[i]));
  });
  return { color, normal, orm };
}

async function encode(page, bytes, quality) {
  return page.evaluate(
    async ({ size, bytes, quality }) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.getContext('2d').putImageData(new ImageData(bytes, size, size), 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
      if (blob?.type !== 'image/webp') throw new Error('Browser lacks WebP encoding');
      return new Uint8Array(await blob.arrayBuffer());
    },
    { size, bytes, quality },
  );
}

const recipes = { asphalt, panel, sheet, stucco, steel, wood, leaf };
const check = process.argv.includes('--check');
const args = process.argv.slice(2).filter((arg) => arg !== '--check');
const names = args.length ? args : Object.keys(recipes);
for (const name of names) {
  if (!Object.hasOwn(recipes, name)) throw new Error(`Unknown surface: ${name}`);
}
const folder = new URL('../public/surfaces/', import.meta.url);
if (!check) await mkdir(folder, { recursive: true });
const browser = await chromium.launch(
  process.env.CHROME_BIN
    ? { executablePath: process.env.CHROME_BIN }
    : { channel: existsSync(chromium.executablePath()) ? 'chromium' : 'chrome' },
);
try {
  const page = await browser.newPage();
  for (const name of names) {
    const maps = bake(recipes[name]);
    for (const [map, pixels] of Object.entries(maps)) {
      const bytes = await encode(page, pixels, map === 'color' ? 0.91 : 1);
      const filename = `${name}-${map}.webp`;
      const file = new URL(filename, folder);
      if (check) {
        if (!(await readFile(file)).equals(bytes)) throw new Error(`Bake mismatch: ${filename}`);
      } else await writeFile(file, bytes);
      console.log(filename, bytes.length);
    }
  }
} finally {
  await browser.close();
}
