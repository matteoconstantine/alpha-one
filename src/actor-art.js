import * as T from 'three';
import { batch, joint, texture } from './viewmodel-parts.js';

// Dimensions on the patterns below are millimetres, with -Z pointing forward.
const mm = 0.001;
const { PI, sin, cos, abs, sign, min } = Math;
const sides = [-1, 1];
const ink = [0x252426, 'leather'];
const leather = [0x463b31, 'leather'];
const canvas = (color) => [color, 'cloth'];
const tape = canvas(0x487fac);
const edge = canvas(0x8ca9bc);
const steel = [0x887e68, 'metal'];
// Atlas rectangles in UV coordinates. Non-printed parts use the kit tile
// (top left); each fabric print has a small bleed margin for mip filtering.
const prints = {
  field: [0.505, 0.505, 0.49, 0.49],
  worn: [0.005, 0.255, 0.49, 0.24],
  plaid: [0.505, 0.005, 0.49, 0.49],
  face: [0, 0, 0.25, 0.25],
  beard: [0.25, 0, 0.25, 0.25],
};
const worn = (color) => [color, 'cloth', 'worn'];

// The two portrait tiles are tinted per person. Paint the creases, beard
// shadow and eyebrows directly on the cheek and jaw contours.
function portrait(ctx, beard, random) {
  ctx.save();
  ctx.translate(beard ? 256 : 0, 768);
  ctx.fillStyle = '#f2ebe5';
  ctx.fillRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.rect(0, 0, 256, 256);
  ctx.clip();
  ctx.translate(128, 300);
  ctx.scale(1.25, -1.25);
  function wash(x, y, width, height, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width, height);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  function patch(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.fill();
  }
  for (const side of sides) {
    ctx.save();
    ctx.scale(side, 1);
    wash(35, 163, 36, 19, '#442e22ca');
    wash(15, 140, 11, 23, '#8b63507f');
    wash(61, 116, 37, 30, '#af755366');
    wash(46, 139, 28, 13, '#ffffff8c');
    wash(80, 175, 25, 73, '#6a513c8c');
    patch('#392d29f0', [
      [11, 174],
      [16, 179],
      [40, 182],
      [54, 179],
      [64, 173],
      [42, 176],
      [18, 172],
    ]);
    patch('#3a241bd6', [
      [18, 161],
      [29, 166],
      [42, 166],
      [53, 163],
      [33, 163],
    ]);
    patch('#763e2670', [
      [20, 155],
      [37, 151],
      [51, 155],
      [40, 150],
      [27, 151],
    ]);
    patch('#91644044', [
      [18, 122],
      [25, 117],
      [34, 96],
      [25, 112],
    ]);
    wash(50, 83, 47, 45, beard ? '#392c24e6' : '#776c609c');
    if (beard) {
      patch('#48342ac2', [
        [75, 148],
        [62, 114],
        [32, 86],
        [19, 83],
        [3, 85],
        [-1, 81],
        [-1, 36],
        [90, 36],
        [90, 160],
      ]);
      patch('#432e23c9', [
        [0, 113],
        [13, 115],
        [25, 109],
        [35, 85],
        [20, 102],
        [3, 105],
      ]);
    }
    ctx.restore();
  }
  wash(0, 91, 35, 12, '#8f3e3c70');
  wash(0, 81, 26, 7, '#624539aa');
  patch('#532625c9', [
    [-27, 93],
    [-15, 97],
    [0, 96],
    [14, 97],
    [27, 93],
    [12, 94],
    [0, 93],
  ]);
  for (let i = 0; i < 1650; ++i) {
    const x = (random() - 0.5) * 154,
      y = random() * 84 + 42;
    if (y < 70 + abs(x) * 0.68 || (y > 103 && y < 114 && abs(x) < 21)) {
      ctx.fillStyle = beard ? '#261e1766' : '#3627192e';
      ctx.fillRect(x, y, 0.8, 1.6);
    }
  }
  ctx.restore();
}

// One shared albedo sheet. Keep the kit's existing decals, normals and surface
// response; the second UV set lets a print wrap around a sewn piece continuously.
let wardrobe;
function clothMaterial(source) {
  if (wardrobe) return wardrobe;
  wardrobe = source.clone();
  wardrobe.normalScale.setScalar(0.52);
  wardrobe.map = texture((ctx, size) => {
    const n = size / 2;
    ctx.drawImage(source.map.image, 0, 0, n, n);
    let seed = 5317;
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    ctx.save();
    ctx.translate(n, 0);
    ctx.beginPath();
    ctx.rect(0, 0, n, n);
    ctx.clip();
    ctx.fillStyle = '#a4a178';
    ctx.fillRect(0, 0, n, n);
    // Overlapping, ragged islands of sage, dust, bark and dry grass.
    for (const [color, count, scale] of [
      ['#61694d', 32, 77],
      ['#807556', 38, 54],
      ['#cbc39a', 34, 39],
      ['#484c39', 27, 32],
      ['#8f946a', 40, 24],
      ['#c4b990', 126, 9],
    ]) {
      ctx.fillStyle = color;
      for (let i = 0; i < count; i++) {
        const x = random() * n,
          y = random() * n,
          r = (0.3 + random()) * scale;
        ctx.beginPath();
        for (let j = 0; j < 35; j++) {
          const a = (j * PI * 2) / 35;
          const d = r * (0.58 + random() * 0.55 + sin(5 * a) * 0.23);
          ctx.lineTo(x + cos(a) * d, y + (sin(a) * 0.64 + cos(a) * 0.24) * d);
        }
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.fillStyle = '#e1dfda';
    ctx.fillRect(0, n, n, n);
    for (let i = 0; i < 55; ++i) {
      const x = random() * n,
        y = n + (random() * n) / 2,
        radius = 12 + random() * 72;
      const stain = ctx.createRadialGradient(x, y, 0, x, y, radius);
      stain.addColorStop(0, i % 3 ? '#4d35201c' : '#ffffff5e');
      stain.addColorStop(1, 'transparent');
      ctx.fillStyle = stain;
      ctx.fillRect(x - radius, Math.max(n, y - radius), 2 * radius, 2 * radius);
    }
    ctx.fillStyle = '#ac493e';
    ctx.fillRect(n, n, n, n);
    for (let i = n; i < size; i += 64) {
      for (const [offset, width, color] of [
        [0, 22, '#231d1e8a'],
        [30, 3, '#ffe1a999'],
        [38, 2, '#fbe3b99e'],
      ]) {
        ctx.fillStyle = color;
        ctx.fillRect(i + offset, n, width, n);
        ctx.fillRect(n, i + offset, n, width);
      }
    }
    portrait(ctx, false, random);
    portrait(ctx, true, random);
    const pixels = ctx.getImageData(0, 0, size, size);
    const data = pixels.data;
    for (let y = 0; y < size; y++) {
      for (let x = y < n ? n : 0; x < size; x++) {
        const i = 4 * (x + y * size);
        const wear = (random() - 0.5) * 34 + ((x + y) % 4 ? 2 : -7);
        data[i] += wear;
        data[i + 1] += wear;
        data[i + 2] += wear;
      }
    }
    ctx.putImageData(pixels, 0, 0);
  });
  wardrobe.map.channel = 1;
  return wardrobe;
}

const point = (v) => new T.Vector3(...v);
const up = new T.Vector3(0, 1, 0);
function between(a, b) {
  const origin = point(a);
  const direction = point(b).sub(origin);
  const length = direction.length();
  const rotation = new T.Quaternion().setFromUnitVectors(up, direction.normalize());
  return { origin, rotation, length };
}

// A small set of tailoring primitives. Everything, including the clothing
// details and printed parts, is still merged into one mesh per rigid joint.
function tailor(parent) {
  const parts = batch(parent);
  const printed = [];
  function box(c, x, y, z, w, h, d, r = 0, rot) {
    parts.block(c, mm * x, mm * y, mm * z, mm * w, mm * h, mm * d, mm * r, rot);
  }
  function oval(c, x, y, z, w, h, d, rot) {
    const shape = new T.SphereGeometry(0.5, 8, 5).scale(w * mm, h * mm, d * mm);
    parts.add(shape, c, x * mm, y * mm, z * mm, rot);
  }
  function mark(label, c, x, y, z, w, h, angle) {
    parts.mark(label, c, x * mm, y * mm, z * mm, w * mm, h * mm, angle);
  }
  function strap(c, width, path, across = [1, 0, 0], thickness = 4) {
    for (let i = 1; i < path.length; ++i) {
      const a = point(path[i - 1]),
        b = point(path[i]);
      const dir = b.clone().sub(a);
      const length = dir.length();
      dir.normalize();
      const normal = point(across).cross(dir).normalize();
      const side = dir.clone().cross(normal);
      const middle = a.lerp(b, 0.5).multiplyScalar(mm);
      const shape = new T.BoxGeometry(width * mm, (length + 2) * mm, thickness * mm);
      shape.applyMatrix4(new T.Matrix4().makeBasis(side, dir, normal));
      parts.add(shape, c, middle.x, middle.y, middle.z);
    }
  }
  // Horizontal sections: height, half-width, half-depth, depth offset,
  // lateral offset. Shape controls the roundness of the cross section.
  function form(c, rows, { n = 12, shape = 1, fold = 0, bend, frame, x = 0, z = 0 } = {}) {
    const vertices = [],
      triangles = [],
      uv = [];
    const bottom = rows[0][0];
    const height = rows.at(-1)[0] - bottom;
    const span = min(0.97, height / 430);
    const offset = (0.5 + sin(x * 0.04 + bottom) * 0.47) * (1 - span);
    const reverse = (frame?.origin.x ?? x) < 0 || parent.name.endsWith('-1');
    for (const [j, [y, rx, rz, dz = 0, dx = 0]] of rows.entries()) {
      for (let i = 0; i <= n; i++) {
        const a = (i * 2 * PI) / n;
        const sx = sin(a),
          sz = cos(a);
        const ripple = fold * (sin(3 * a + j) + 0.63 * sin(2 * a - j * 0.55));
        const px = x + dx + sign(sx) * abs(sx) ** shape * (rx + ripple * 0.54);
        const pz = z + dz + sign(sz) * abs(sz) ** shape * (rz + ripple * 0.4);
        const py = y + ripple + (bend ? bend(sx, sz, y) : 0);
        vertices.push(px, py, pz);
        if (c[2] === 'face' || c[2] === 'beard') {
          const u = sz < 0 ? 0.5 + px / 204.8 : i < n / 2 ? 0.985 : 0.015;
          uv.push(u, min(0.98, (y - 35.2) / 204.8));
        } else {
          const v = offset + ((y - bottom) / height) * span;
          const u = c[2] === 'field' ? (0.86 * i) / n + c[3] : i / n;
          uv.push(u, reverse ? 1 - v : v);
        }
        const k = j * (n + 1) + i;
        if (i < n && j) triangles.push(k - n - 1, k - n, k, k, k - n, k + 1);
      }
    }
    const top = (n + 1) * (rows.length - 1);
    for (let i = 1; i < n - 1; ++i) triangles.push(0, i + 1, i, top, top + i, top + i + 1);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(triangles);
    g.computeVertexNormals();
    // Close the normal seam while keeping the two sides of the print separate.
    const normals = g.attributes.normal;
    for (let i = 0; i <= top; i += n + 1) {
      const v = new T.Vector3().fromBufferAttribute(normals, i);
      v.add(new T.Vector3().fromBufferAttribute(normals, i + n)).normalize();
      normals.setXYZ(i, v.x, v.y, v.z);
      normals.setXYZ(i + n, v.x, v.y, v.z);
    }
    if (frame) g.applyQuaternion(frame.rotation).translate(...frame.origin.toArray());
    g.scale(mm, mm, mm);
    if (c[2]) printed.push({ g, c, pattern: g.attributes.uv.clone() });
    else parts.add(g, c, 0, 0, 0);
  }
  function finish() {
    // Append the panels last so their original pattern UVs can be restored
    // in the same order after batch() projects the kit's microscopic textures.
    let count = 0;
    for (const { g, c, pattern } of printed) {
      parts.add(g, c, 0, 0, 0);
      count += pattern.count;
    }
    parts.finish();
    const mesh = parent.children.at(-1);
    if (!mesh.material.map || !count) return;
    mesh.material = clothMaterial(mesh.material);
    const uv = mesh.geometry.attributes.uv;
    const print = uv.clone();
    let k = uv.count - count;
    for (let i = 0; i < k; i++) print.setXY(i, uv.getX(i) * 0.5, 0.5 + uv.getY(i) * 0.5);
    for (const { c, pattern } of printed) {
      const [u, v, w, h] = prints[c[2]];
      for (let i = 0; i < pattern.count; i++) {
        print.setXY(k++, u + w * pattern.getX(i), v + h * pattern.getY(i));
      }
    }
    mesh.geometry.setAttribute('uv1', print);
  }
  return { form, oval, box, strap, mark, finish };
}

function outfit(team, v) {
  const ally = team === 0,
    civilian = team === 2,
    irregular = team === 1;
  const tone = civilian ? 2 : (v + team * 2) % 5;
  const skin = [0xc98f69, 0x885337, 0xd6a27e, 0xa3684c, 0xb87f55][tone];
  const shade = [0x935c46, 0x573124, 0xab7152, 0x734431, 0x825335][tone];
  const camo = [[0xf4f0db, 0xdbdfcd, 0xefe6c9, 0xd9dec7, 0xffefd6][v], 'cloth', 'field', v * 0.035];
  return {
    ally,
    civilian,
    irregular,
    v,
    skin: [skin, 'leather'],
    shade: [shade, 'leather'],
    hair: canvas([0x49332a, 0x251f1b, 0x564338, 0x292322, 0x3b2e23][tone]),
    camo,
    shirt: ally ? camo : worn(civilian ? 0x47718a : [0x963e37, 0x474649, 0x843938, 0x663535, 0x494446][v]),
    pants: ally ? camo : worn(civilian ? 0x374e61 : [0x4a4541, 0x78624f, 0x3f4245, 0x524f45, 0x735c48][v]),
    vest: ally ? worn(v % 2 ? 0x74744e : 0x837957) : worn(civilian ? 0xff8529 : 0x423d39),
    web: canvas(ally ? (v % 2 ? 0x9e986b : 0xb69e75) : 0x73634e),
    trim: canvas(ally ? 0x585439 : 0x37322f),
    boots: [ally ? 0x816648 : civilian ? 0x9b653c : 0x413733, 'leather'],
    scarf: [v % 2 ? 0xf2e3d1 : 0xfffcf4, 'cloth', 'plaid'],
    rolled: civilian || v === 0 || v === 3,
  };
}

function face(h, { skin, shade, hair, v, civilian }) {
  const beard = !civilian && (v === 0 || v === 2 || v === 3);
  h.form(skin, [
    [-38, 77, 75, 10],
    [42, 64, 69, 15],
    [111, 68, 68, 10],
  ]);
  h.form(
    [...skin, beard ? 'beard' : 'face'],
    [
      [46, 23, 32, -55],
      [56, 44, 51, -42],
      [77, 64, 69, -25],
      [96, 71, 80, -15],
      [118, 76, 87, -4],
      [141, 83, 94],
      [161, 82, 96, 7],
      [178, 85, 101, 5],
      [209, 85, 101, 6],
      [251, 77, 93, 10],
      [284, 54, 70, 14],
      [297, 23, 46, 15],
    ],
    { n: 20, shape: 0.85 },
  );
  h.form(hair, [
    [91, 48, 44, 52],
    [123, 79, 69, 43],
    [186, 89, 93, 24],
    [224, 89, 107, 10],
    [283, 60, 82, 14],
  ]);
  // The brow and cheek sections frame a recessed eye line. Avoid brilliant
  // white here: at a distance it reads as a pair of lights.
  for (const s of sides) {
    const turn = [0, -s * 0.28, 0];
    h.oval(skin, s * 87, 142, 5, 29, 61, 38, [0.14, 0, -s * 0.12]);
    h.oval(shade, s * 97, 143, 4, 10, 36, 23);
    h.oval([0xad9483, 'leather'], s * 34, 161, -86, 25, 7, 5, turn);
    h.oval(ink, s * 33, 162, -88, 10, 9, 4, turn);
  }
  h.form(
    skin,
    [
      [118, 7, 9, -99],
      [125, 15, 16, -101],
      [134, 12, 15, -103],
      [175, 7, 6, -94],
    ],
    { n: 8 },
  );
}

function helmet(h, k) {
  const bend = (sx, sz, y) => (72 * Math.max(0, -sz) ** 1.4 + 14 * sx * sx) * min(1, (319 - y) / 125);
  h.form(
    ink,
    [
      [138, 114, 128, 4],
      [145, 123, 142, 4],
      [163, 127, 144, 4],
    ],
    { n: 16, bend },
  );
  h.form(
    k.camo,
    [
      [149, 125, 144, 4],
      [174, 128, 146, 4],
      [215, 127, 146, 4],
      [258, 120, 139, 4],
      [296, 102, 118, 4],
      [322, 76, 94, 4],
      [337, 48, 64, 4],
      [344, 22, 32, 4],
    ],
    { n: 16, fold: 1.5, bend },
  );
  h.form(
    k.trim,
    [
      [162, 130, 148, 4],
      [199, 130, 149, 4],
    ],
    { n: 16, bend },
  );
  h.form(
    tape,
    [
      [173, 131, 150, 4],
      [194, 131, 151, 4],
    ],
    { n: 16, bend },
  );
  for (const s of sides) {
    h.strap(
      k.trim,
      17,
      [
        [s * 101, 202, -44],
        [s * 87, 119, -36],
        [s * 56, 54, -53],
        [0, 43, -55],
      ],
      [0, 0, 1],
      6,
    );
    h.strap(
      k.trim,
      13,
      [
        [s * 107, 163, 55],
        [s * 87, 112, 9],
        [s * 70, 80, -44],
      ],
      [0, 0, 1],
    );
    h.box(ink, s * 84, 108, -37, 12, 23, 25, 0, [0, 0, -s * 0.32]);
    h.box(k.web, s * 90, 107, -37, 3, 9, 20);
  }
}

function headgear(h, k) {
  if (k.ally) return helmet(h, k);
  if (k.civilian) {
    h.form(
      0xf3a636,
      [
        [197, 111, 136],
        [209, 118, 142],
        [263, 109, 132],
        [307, 80, 103],
        [328, 39, 63],
      ],
      { n: 16 },
    );
    h.form(
      0xffb333,
      [
        [194, 130, 164, -11],
        [204, 130, 168, -11],
        [209, 114, 144],
      ],
      { n: 16 },
    );
    h.strap(0xffbd43, 45, [
      [0, 255, -135],
      [0, 306, -108],
      [0, 334, -62],
      [0, 334, 62],
      [0, 306, 108],
      [0, 255, 135],
    ]);
    return;
  }
  const mask = canvas(0x343035);
  if (k.v === 1 || k.v === 4) {
    h.form(
      mask,
      [
        [-4, 79, 87],
        [61, 89, 104],
        [108, 101, 115, -3],
        [139, 104, 123, -5],
      ],
      { bend: (sx, sz) => 10 * cos(sx * 5) - 4 * sz, fold: 2 },
    );
    h.form(
      mask,
      [
        [51, 88, 67, 37],
        [122, 109, 99, 22],
        [178, 101, 110, 9],
        [238, 97, 115, 4],
        [274, 60, 63],
      ],
      {
        bend: (sx, sz, y) => (y === 178 ? 15 * -sz : 0),
      },
    );
  } else if (k.v === 0) {
    h.form(
      k.scarf,
      [
        [-13, 119, 129],
        [29, 122, 136],
        [54, 110, 118],
        [81, 118, 132],
        [98, 102, 123],
        [121, 107, 129],
        [129, 105, 127],
      ],
      {
        n: 16,
        fold: 4,
        bend: (sx, sz) => 9 * sx - 9 * sz + 6 * sin(3 * sx),
      },
    );
  }
  if (k.v === 2 || k.v === 4) {
    const wool = worn(k.v === 2 ? 0x44413c : 0x863932);
    h.form(
      wool,
      [
        [180, 101, 121],
        [224, 106, 123],
        [266, 102, 116],
        [307, 75, 89, 11],
        [334, 25, 37, 22, 10],
      ],
      { fold: 3 },
    );
    h.form(
      wool,
      [
        [171, 104, 123],
        [179, 111, 128],
        [225, 110, 127],
        [232, 103, 121],
      ],
      {
        bend: (sx, sz) => -26 * sz - 5 * sx,
      },
    );
    h.box(k.web, 54, 213, -116, 23, 27, 6, 0, [0, -0.47, 0]);
    return;
  }
  const cap = worn(k.v === 1 ? 0x90413d : k.v === 3 ? 0x645042 : 0x393736);
  const tilt = (sx, sz, y) => (-19 * sz - 4 * sx) * T.MathUtils.clamp((280 - y) / 68, 0, 1);
  h.form(
    cap,
    [
      [179, 106, 128],
      [198, 108, 130],
      [246, 108, 126, 2],
      [281, 96, 114, 5],
      [310, 77, 89, 9],
      [324, 44, 55, 12],
      [330, 18, 26, 12],
    ],
    { fold: 1.4, n: 16, bend: tilt },
  );
  h.form(
    cap,
    [
      [193, 104, 85, -128],
      [204, 106, 84, -128],
    ],
    {
      n: 16,
      shape: 0.8,
      bend: (sx, sz) => 14 * sz - 22 * sx * sx,
    },
  );
  h.oval(k.trim, 0, 331, 11, 20, 12, 21);
  h.box(ink, 0, 179, 129, 87, 34, 8, 0, [0, 0, 0.05]);
  h.box(cap, 0, 169, 133, 87, 14, 6, 0, [0, 0, 0.05]);
  h.box(k.web, 28, 170, 137, 13, 14, 4);
}

function pouch(b, k, x, y, z, w, h, d, color = k.vest) {
  const s = sign(z);
  const front = z + (s * d) / 2;
  b.form(
    color,
    [
      [y - h / 2, w * 0.4, d * 0.39],
      [y - h * 0.38, w / 2, d / 2],
      [y + h * 0.37, w * 0.49, d * 0.48],
      [y + h / 2, w * 0.4, d * 0.38],
    ],
    { x, z, n: 8, shape: 0.42, fold: 1.6 },
  );
  b.box(k.web, x, y + h * 0.25, front, w * 0.91, h * 0.41, 9);
  b.box(k.trim, x, y + h * 0.02, front + s * 6, w * 0.24, h * 0.46, 6);
  b.box(steel, x, y, front + s * 10, w * 0.28, 9, 4);
}

function bag(b, k) {
  // Canvas pack: gathered base, top flap, webbing ladder and grab loop.
  b.form(
    k.vest,
    [
      [122, 102, 48],
      [140, 140, 66],
      [234, 147, 77],
      [337, 142, 68],
      [419, 126, 60],
      [445, 104, 45],
    ],
    { z: 190, shape: 0.55, fold: 4 },
  );
  b.strap(
    k.trim,
    22,
    [
      [-52, 419, 190],
      [-38, 474, 193],
      [38, 474, 193],
      [52, 419, 190],
    ],
    [0, 0, 1],
    9,
  );
  b.form(
    k.web,
    [
      [320, 131, 43],
      [338, 145, 59],
      [410, 135, 52],
      [433, 111, 39],
    ],
    { z: 213, shape: 0.49, fold: 2 },
  );
  b.box(tape, 0, 373, 270, 211, 70, 13);
  b.mark('ALLIES', 0xe7dfbe, 0, 373, 278, 193, 54);
  for (let i = 0; i < 3; i++) {
    const y = 180 + i * 43;
    b.box(k.web, 0, y, 263, 224, 24, 11);
    for (const x of [-34, 34]) b.box(k.vest, x, y, 270, 5, 24, 3);
  }
  for (const s of sides) {
    b.strap(k.trim, 24, [
      [s * 102, 414, 252],
      [s * 105, 313, 268],
      [s * 103, 158, 268],
      [s * 101, 121, 229],
    ]);
    b.box(ink, s * 105, 304, 271, 36, 45, 12);
    b.box(k.web, s * 105, 306, 278, 24, 12, 5);
    b.box(k.trim, s * 123, 29, 107, 23, 72, 12);
  }
  if (k.v % 2) {
    pouch(b, k, -38, 217, 279, 104, 102, 45, k.camo);
  } else {
    const frame = between([-151, 135, 243], [151, 135, 243]);
    b.form(
      k.camo,
      [
        [0, 33, 29],
        [12, 42, 47],
        [86, 39, 41],
        [183, 46, 45],
        [291, 40, 43],
        [302, 33, 34],
      ],
      { frame, fold: 3 },
    );
    for (const x of [61, 232])
      b.form(
        k.trim,
        [
          [x, 47, 48],
          [x + 26, 47, 48],
        ],
        { frame },
      );
  }
}

function vest(b, k) {
  b.form(
    k.vest,
    [
      [138, 151, 133],
      [154, 183, 148],
      [243, 189, 157],
      [334, 188, 166],
      [410, 173, 160],
      [461, 134, 134],
    ],
    { shape: 0.6, fold: 2 },
  );
  b.form(
    k.trim,
    [
      [163, 189, 153],
      [197, 194, 158],
    ],
    { shape: 0.62 },
  );
  for (const s of sides) {
    b.strap(
      k.web,
      60,
      [
        [s * 125, 342, -155],
        [s * 129, 445, -131],
        [s * 122, 507, -68],
        [s * 121, 524, 3],
        [s * 120, 494, 87],
        [s * 125, 427, 147],
        [s * 135, 282, 147],
      ],
      [1, 0, 0],
      14,
    );
    b.box(k.trim, s * 136, 303, 155, 62, 24, 9);
    b.box(k.web, s * 136, 302, 160, 42, 8, 4);
    b.box(k.trim, s * 129, 410, -145, 61, 40, 18, 0, [-0.21]);
    b.box(ink, s * 129, 404, -157, 47, 20, 9, 0, [-0.21]);
    b.box(k.web, s * 129, 403, -162, 33, 8, 4);
  }
  if (k.ally) {
    b.box(tape, 0, 396, -166, 164, 53, 8, 0, [0.09]);
    b.mark('ALLIES', 0xe7dfbe, 0, 396, -172, 151, 41, [0.09, PI, 0]);
    b.mark('mesh', 0xc6bea1, 0, 343, -168, 151, 31, PI);
    for (let i = -1; i <= 1; ++i) pouch(b, k, i * 91, 230, -176, 86, 158, 66);
    bag(b, k);
  } else {
    // Worn shoulder satchel and diagonal strap across the back.
    b.strap(k.web, 46, [
      [-153, 421, 132],
      [-74, 376, 164],
      [68, 236, 164],
      [156, 125, 132],
      [188, 71, 98],
    ]);
    b.strap(leather, 41, [
      [-140, 453, -120],
      [-89, 410, -161],
      [61, 278, -172],
      [172, 169, -138],
      [197, 62, -48],
      [193, 57, 92],
    ]);
    b.box(steel, -46, 331, 171, 58, 36, 7, 0, [0, 0, -0.78]);
    b.box(k.trim, -46, 331, 176, 43, 19, 4, 0, [0, 0, -0.78]);
    pouch(b, k, 161, 47, 112, 156, 174, 117, worn(0x745846));
    pouch(b, k, -64, 242, -170, 142, 124, 53);
    pouch(b, k, 67, 208, -177, 101, 103, 56);
    b.mark('seam', 0xaa997e, 161, 114, 177, 103, 19);
  }
}

function torso(b, k) {
  b.form(
    k.pants,
    [
      [-75, 121, 83, 6],
      [-46, 174, 106, 12],
      [25, 176, 115, 9],
      [63, 161, 104],
    ],
    { shape: 0.74, fold: 4 },
  );
  b.form(
    k.shirt,
    [
      [17, 169, 111],
      [72, 178, 119],
      [87, 165, 111],
      [126, 178, 118],
      [161, 172, 106],
      [270, 175, 122],
      [390, 199, 129, -6],
      [443, 222, 115],
      [484, 208, 99],
      [517, 133, 80],
      [536, 78, 66],
    ],
    { shape: 0.8, fold: 5, n: 16 },
  );
  b.form(
    k.civilian ? leather : ink,
    [
      [19, 188, 122, 5],
      [77, 183, 127, 5],
    ],
    { shape: 0.73 },
  );
  b.box(steel, 0, 50, -122, 67, 46, 8);
  b.box(k.trim, 0, 50, -128, 47, 27, 5);
  if (k.civilian) {
    const stripe = canvas(0xffedb7);
    b.form(
      k.vest,
      [
        [82, 183, 131],
        [285, 191, 140],
        [411, 211, 147],
        [448, 222, 137],
        [483, 212, 116],
        [520, 155, 91],
        [535, 110, 86],
      ],
      { shape: 0.71, fold: 3 },
    );
    for (const y of [132, 228])
      b.form(
        stripe,
        [
          [y, 195, 145],
          [y + 39, 197, 146],
        ],
        { shape: 0.74 },
      );
    for (const s of sides) {
      b.strap(stripe, 44, [
        [s * 118, 257, -139],
        [s * 122, 413, -143],
        [s * 112, 490, -113],
        [s * 105, 535, -59],
        [s * 105, 537, 58],
        [s * 112, 490, 113],
        [s * 122, 413, 143],
        [s * 118, 257, 139],
      ]);
    }
    b.strap(ink, 10, [
      [0, 82, -137],
      [0, 266, -149],
      [0, 410, -153],
      [0, 490, -121],
      [0, 516, -99],
    ]);
    b.mark('CIVIL', 0xffeebc, 0, 396, 151, 179, 54);
  } else {
    vest(b, k);
    pouch(b, k, -166, 47, 55, 95, 123, 124);
    if (k.ally) pouch(b, k, 175, 38, 21, 82, 117, 109, k.trim);
  }
  if (k.irregular) {
    // Uneven folds and a loose tail distinguish a tied scarf from a collar.
    b.form(
      k.scarf,
      [
        [473, 143, 146],
        [489, 155, 158],
        [518, 139, 140],
        [534, 149, 156],
        [548, 131, 138],
        [573, 137, 144],
        [593, 113, 106],
        [586, 80, 77],
      ],
      {
        n: 18,
        fold: 4,
        bend: (sx, sz, y) => (0.33 * (y - 530) - 37) * Math.max(0, -sz) ** 3 + 14 * sx + 6 * sin(6 * sx),
      },
    );
    b.form(
      k.scarf,
      [
        [302, 22, 9, 186, -83],
        [329, 35, 11, 182, -104],
        [425, 39, 20, 165, -70],
        [482, 35, 20, 143, -91],
        [545, 31, 21, 112, -83],
      ],
      { n: 8, fold: 4 },
    );
  } else {
    b.form(
      k.ally ? k.trim : k.shirt,
      [
        [489, 115, 112],
        [533, 102, 99],
        [568, 109, 101],
        [559, 78, 75],
      ],
      { fold: 4, bend: (sx, sz) => 15 * sz + 5 * sx },
    );
    if (k.ally)
      b.form(
        k.web,
        [
          [548, 109, 104],
          [565, 112, 104],
          [569, 101, 96],
          [557, 77, 73],
        ],
        { bend: (sx, sz) => 15 * sz + 5 * sx },
      );
  }
}

function sleeve(b, k, s) {
  const shoulder = [s * 204, -9, 5];
  const elbow = k.civilian ? [s * 234, -259, -86] : s < 0 ? [-284, -216, -165] : [242, -161, -234];
  const wrist = k.civilian ? [s * 49, -309 + s * 15, -201] : s < 0 ? [-75, -76, -311] : [20, -58, -464];
  const upper = between(elbow, shoulder);
  const l = upper.length;
  b.form(
    k.shirt,
    [
      [-43, 37, 43],
      [-22, 62, 66],
      [5, 66, 69],
      [24, 59, 59],
      [43, 70, 65],
      [74, 63, 62],
      [107, 73, 72],
      [l - 82, 76, 78],
      [l - 31, 83, 84],
      [l, 79, 83],
      [l + 38, 67, 60],
      [l + 61, 35, 40],
    ],
    { frame: upper, n: 12, fold: 5 },
  );
  if (k.ally) {
    b.form(
      tape,
      [
        [l - 140, 78, 79],
        [l - 133, 81, 81],
        [l - 76, 82, 83],
        [l - 70, 80, 79],
      ],
      { frame: upper, fold: 2 },
    );
    b.form(
      edge,
      [
        [l - 130, 82, 82],
        [l - 125, 82, 82],
      ],
      { frame: upper },
    );
  } else if (k.irregular && s === -1) {
    b.form(
      k.scarf,
      [
        [l - 139, 82, 82],
        [l - 114, 84, 84],
        [l - 97, 82, 82],
      ],
      { frame: upper, fold: 3, bend: (sx) => 13 * sx },
    );
  }
  const fore = between(wrist, elbow);
  const h = fore.length;
  if (k.rolled) {
    b.form(
      k.skin,
      [
        [-13, 36, 35],
        [49, 36, 38],
        [h * 0.46, 46, 49],
        [h - 95, 56, 54],
        [h - 34, 54, 54],
      ],
      { frame: fore, n: 10 },
    );
    b.form(
      k.shirt,
      [
        [h - 100, 57, 57],
        [h - 87, 68, 66],
        [h - 61, 70, 66],
        [h - 48, 62, 62],
        [h - 28, 69, 65],
        [h + 6, 59, 56],
      ],
      { frame: fore, fold: 3 },
    );
  } else {
    b.form(
      k.shirt,
      [
        [9, 45, 42],
        [28, 46, 43],
        [52, 57, 53],
        [69, 49, 52],
        [99, 62, 62],
        [126, 57, 56],
        [h - 95, 70, 67],
        [h - 60, 62, 59],
        [h - 33, 72, 71],
        [h + 24, 49, 53],
      ],
      { frame: fore, fold: 5 },
    );
  }
  const [x, y, z] = wrist;
  if (k.civilian) {
    b.oval(k.skin, s * 24, y, z - 16, 105, 81, 75, [0, s * 0.18, -s * 0.18]);
    b.oval(k.skin, s * 16, y + 28, z - 45, 64, 26, 31, [0, -s * 0.33, s * 0.21]);
    for (let i = 0; i < 4; i++) {
      b.oval(k.skin, s * 12, y + 16 - i * 16, z - 47 + s * 7, 74, 18, 26, [0, -s * 0.25, -s * 0.09]);
    }
    return;
  }
  const glove = k.ally ? leather : ink;
  b.form(
    ink,
    [
      [-15, 45, 43],
      [34, 47, 47],
      [43, 43, 42],
    ],
    { frame: fore, n: 10 },
  );
  b.form(
    k.trim,
    [
      [15, 47, 47],
      [31, 48, 48],
    ],
    { frame: fore, n: 10 },
  );
  b.oval(glove, x - s * 22, y + 4, z - 23, 113, 94, 116, [0, 0, -s * 0.3]);
  b.oval(glove, x - s * 23, y + 35, z - 32, 44, 55, 104, [0.17, s * 0.4]);
  for (let i = 0; i < 4; i++) {
    b.oval(glove, x - s * 57, y - 8 - i * 1.8, z - 64 + i * 22, 62, 52, 25, [0, 0.11, s * 0.31]);
  }
}

function thigh(b, k, s) {
  b.form(
    k.pants,
    [
      [-452, 51, 57],
      [-416, 74, 88],
      [-382, 78, 86],
      [-349, 71, 78],
      [-323, 79, 84],
      [-287, 78, 85],
      [-204, 90, 95],
      [-115, 96, 109],
      [-22, 97, 115, 5],
      [32, 80, 93, 7],
    ],
    { fold: 5, shape: 0.87 },
  );
  if (k.civilian) {
    b.strap(
      k.shirt,
      6,
      [
        [s * 94, -28, 8],
        [s * 93, -193, 8],
        [s * 80, -390, 8],
      ],
      [0, 0, 1],
    );
    return;
  }
  if (k.ally || s < 0) {
    b.form(
      k.ally ? k.camo : k.pants,
      [
        [-247, 21, 47],
        [-227, 32, 73],
        [-134, 32, 69],
        [-111, 20, 65],
      ],
      { x: s * 91, n: 8, shape: 0.6, fold: 3 },
    );
    b.box(k.ally ? k.vest : k.web, s * 122, -139, -3, 13, 48, 134, 0, [0.1]);
    b.box(k.trim, s * 131, -153, -3, 6, 33, 23);
    b.mark('seam', 0xc2ab89, s * 124, -211, -2, 82, 22, (s * PI) / 2);
  }
  if (k.ally)
    b.form(
      k.trim,
      [
        [-314, 83, 88],
        [-286, 84, 89],
      ],
      { fold: 1.5 },
    );
}

function shin(b, k) {
  b.form(
    k.boots,
    [
      [-406, 59, 65],
      [-351, 62, 65],
      [-331, 58, 58],
    ],
    { n: 10 },
  );
  b.form(
    k.pants,
    [
      [-348, 72, 71],
      [-330, 79, 79],
      [-307, 73, 69],
      [-285, 77, 73],
      [-266, 65, 66, 5],
      [-233, 76, 75, 9],
      [-191, 73, 72, 13],
      [-136, 82, 84, 14],
      [-76, 74, 74, 8],
      [-51, 78, 88],
      [-27, 75, 82],
      [14, 78, 86],
      [51, 53, 64],
    ],
    { fold: 5 },
  );
  if (k.ally) {
    b.form(
      k.trim,
      [
        [-117, 83, 89, 9],
        [-91, 82, 89, 9],
      ],
      { fold: 1.5 },
    );
    b.form(
      k.vest,
      [
        [-85, 41, 14],
        [-48, 68, 29],
        [15, 72, 37],
        [68, 52, 18],
      ],
      { z: -65, shape: 0.68, n: 10 },
    );
    b.form(
      k.trim,
      [
        [-49, 37, 5],
        [4, 51, 12],
        [33, 39, 9],
      ],
      { z: -96, shape: 0.64, n: 8 },
    );
    b.mark('mesh', 0xbfb28e, 0, -5, -109, 65, 37, [-0.07, PI, 0]);
  } else if (k.irregular) {
    b.form(
      k.trim,
      [
        [-60, 53, 21],
        [16, 61, 24],
        [52, 49, 13],
      ],
      { z: -64, shape: 0.64, n: 8 },
    );
  }
}

function boot(b, k) {
  b.form(
    ink,
    [
      [-90, 67, 131, -57],
      [-84, 72, 138, -57],
      [-62, 71, 138, -57],
    ],
    { shape: 0.61, bend: (sx, sz, y) => (y === -90 ? 0 : 10 * Math.max(0, -sz) ** 6) },
  );
  b.form(
    k.boots,
    [
      [-65, 70, 134, -56],
      [-31, 68, 133, -57],
      [-12, 66, 119, -44],
      [4, 62, 88, -17],
      [38, 62, 74, -4],
      [79, 69, 71],
    ],
    { shape: 0.73 },
  );
  b.form(
    leather,
    [
      [52, 72, 76],
      [68, 74, 79],
      [79, 70, 76],
    ],
    { shape: 0.75 },
  );
  for (let i = 0; i < 3; i++) {
    b.box(k.web, 0, 39 - i * 19, -78 - i * 17, 69, 6, 10, 0, [-0.6, 0, (i % 2 ? -1 : 1) * 0.1]);
  }
}

export const thighLength = 0.43,
  shinLength = 0.425;
export function buildActor(team, variant) {
  const k = outfit(team, variant);
  const root = new T.Group();
  const hips = joint(root, 'hips');
  const trunk = joint(hips, 'trunk');
  const chest = tailor(trunk);
  torso(chest, k);
  chest.finish();
  const head = tailor(joint(trunk, 'head', 0, 0.538, -0.019));
  face(head, k);
  headgear(head, k);
  head.finish();
  const hands = tailor(joint(trunk, 'arms', 0, 0.463, 0));
  for (const s of sides) {
    sleeve(hands, k, s);
    const leg = joint(hips, `leg${s}`, s * 0.092, 0, 0);
    const knee = joint(leg, `knee${s}`, 0, -thighLength, 0);
    const ankle = joint(knee, `ankle${s}`, 0, -shinLength, 0);
    const pants = tailor(leg),
      calf = tailor(knee),
      foot = tailor(ankle);
    thigh(pants, k, s);
    shin(calf, k);
    boot(foot, k);
    pants.finish();
    calf.finish();
    foot.finish();
  }
  if (!k.civilian) {
    // A single unmarked dark prop shared by both sides.
    hands.box(ink, -22, 1, -336, 77, 99, 510, 15);
    hands.box([0x302f2d, 'leather'], -22, 15, -615, 48, 46, 170, 8);
  }
  hands.finish();
  return root;
}
