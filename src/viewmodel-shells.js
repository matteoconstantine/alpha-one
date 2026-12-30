import { batch, joint } from './viewmodel-parts.js';

// Local artwork coordinates: +Y up, +Z towards the viewer. A single scale
// on the rig converts these to overlay units; none enter the simulation.
const { PI, cos, sin } = Math;
const across = [0, 0, PI / 2],
  along = [PI / 2];
const black = [0x23231f, 'polymer'],
  grip = [0x282824, 'grip'];
const iron = [0x454641, 'metal'],
  silver = [0x8c8b81, 'metal'];
const oxide = [0x383938, 'oxide'],
  parker = [0x5f5a49, 'oxide'];
const walnut = [0x88472b, 'walnut'],
  canvas = [0x897957, 'canvas'];
const dark = 0x151411,
  white = 0xbbb6a3;

export const designs = [
  {
    build: service,
    trim: oxide,
    height: 78,
    depth: 19,
    reach: 192,
    palm: [-36, -85, 8],
    core: [0, -132, 20],
    window: [66, 46],
  },
  {
    build: compact,
    trim: parker,
    height: 99,
    depth: 29,
    reach: 352,
    palm: [-38, -75, -194],
    core: [0, -96, -112],
    window: [87, 57],
  },
  {
    build: patrol,
    trim: iron,
    height: 122,
    depth: 42,
    reach: 487,
    palm: [-47, -75, -273],
    core: [0, -92, -137],
    window: [88, 88],
  },
];

function ring(x, y, radius, count = 36) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i * 2 * PI) / count;
    return [x + radius * cos(a), y + radius * sin(a)];
  });
}

function chamfer(x, y, w, h, r) {
  const l = x - w / 2,
    a = x + w / 2,
    b = y - h / 2,
    t = y + h / 2;
  return [
    [l + r, b],
    [a - r, b],
    [a, b + r],
    [a, t - r],
    [a - r, t],
    [l + r, t],
    [l, t - r],
    [l, b + r],
  ];
}

// Inset, bright lip and recessed polygon. Most are on the camera-facing side.
function stud(b, x, y, z, r = 4) {
  const s = Math.sign(x);
  b.drum(black, x, y, z, r, r, 1.8, across, false, 10);
  b.drum(silver, x + s, y, z, r * 0.71, r * 0.74, 1.2, across, false, 10);
  b.drum(dark, x + s * 1.7, y, z, r * 0.38, r * 0.38, 0.4, across, false, 6);
}

function rivets(b, z, x, y) {
  for (const s of [-1, 1]) {
    b.drum(iron, s * x, y, z, 3.5, 4, 2, along, false, 10);
    b.drum(dark, s * x, y, z + 1.1, 1.8, 1.8, 0.5, along, false, 6);
  }
}

// Extruded silhouettes for the three fictional props. Keep small flourishes
// on the sides facing the camera; the opposite side also appears in the shop.
function service(b, drive, core) {
  b.panel(
    black,
    0,
    54,
    [
      [-184, 0],
      [57, 0],
      [59, -27],
      [40, -39],
      [57, -127],
      [44, -140],
      [-9, -140],
      [-36, -49],
      [-91, -46],
      [-114, -24],
      [-181, -22],
    ],
    3,
  );
  drive.plate(oxide, -64, 253, chamfer(0, 14, 60, 48, 8), 2);
  drive.block(iron, 0, 35, -66, 48, 4, 247, 1);
  drive.plate(black, 65, 4, chamfer(0, 13, 54, 40, 6), 1);
  drive.plate(iron, 68, 2, chamfer(0, 15, 42, 31, 5), 0.8);
  rivets(drive, 70, 13, 15);
  for (const s of [-1, 1]) {
    b.panel(
      grip,
      s * 28,
      3,
      [
        [-27, -41],
        [31, -35],
        [47, -124],
        [-5, -124],
      ],
      1,
    );
    for (let i = 0; i < 9; i++) drive.block(black, s * 31.7, 13, 9 + i * 5, 2, 32, 2.6, 0, [0.14]);
    drive.block(iron, s * 31, 10, -91, 2, 18, 136, 0.8);
    drive.mark('emblem', white, s * 32.2, 9, -129, 23, 10, (s * PI) / 2);
    for (const z of [-55, -8, 31]) stud(b, s * 28, -22, z, 3.6);
  }
  core.block(black, 0, -6, 0, 67, 19, 79, 5, [0.05]);
  core.block(oxide, 0, -10, 3, 62, 7, 78, 2);
}

function compact(b, drive, core, kit) {
  b.panel(
    black,
    0,
    62,
    [
      [-260, 20],
      [100, 20],
      [99, -38],
      [45, -44],
      [53, -143],
      [-2, -140],
      [-28, -63],
      [-88, -62],
      [-152, -73],
      [-163, -47],
      [-265, -35],
    ],
    4,
  );
  b.panel(
    oxide,
    0,
    41,
    [
      [53, 32],
      [235, 26],
      [271, 17],
      [274, -93],
      [241, -98],
      [205, -46],
      [121, -28],
      [67, -24],
    ],
    3,
  );
  b.block(grip, 0, -38, 267, 52, 124, 24, 6, [0.04]);
  drive.block(oxide, 0, 14, -37, 74, 64, 303, 13);
  drive.plate(black, 116, 13, chamfer(0, 7, 76, 75, 15), 2);
  drive.mark('mesh', white, 0, 9, 125, 50, 19);
  b.block(parker, 0, -1, -227, 79, 84, 151, 14);
  b.drum(oxide, 0, 4, -kit.reach + 28, 15, 17, 68, along);
  for (const s of [-1, 1]) {
    b.panel(
      grip,
      s * 31,
      4,
      [
        [-26, -46],
        [35, -47],
        [42, -126],
        [4, -126],
      ],
      1,
    );
    for (let i = 0; i < 11; i++) b.block(black, s * 39.4, -6, -279 + i * 11, 3, 54, 5, 1, [0.19]);
    drive.block(iron, s * 37, 16, -8, 2, 11, 135, 0.4);
    for (const z of [-125, -81, 71]) stud(drive, s * 37, 0, z);
    drive.mark('emblem', white, s * 38, -7, 14, 30, 14, (s * PI) / 2);
    core.block(iron, s * 26, -11, -8, 2, 127, 32, 1, [-0.1]);
  }
  core.panel(
    oxide,
    0,
    47,
    [
      [-35, 47],
      [23, 48],
      [13, -82],
      [-41, -91],
    ],
    3,
  );
  core.block(black, 0, -83, -15, 54, 14, 65, 3, [-0.12]);
  b.block(black, 0, 46, 9, 55, 9, 225, 2);
  rivets(drive, 124, 24, -13);
}

function patrol(b, drive, core, kit) {
  b.panel(
    oxide,
    0,
    74,
    [
      [-209, 38],
      [82, 38],
      [106, 22],
      [106, -19],
      [48, -25],
      [29, -52],
      [-57, -53],
      [-92, -74],
      [-183, -73],
      [-200, -27],
    ],
    3,
  );
  b.panel(
    walnut,
    0,
    56,
    [
      [84, 29],
      [143, 29],
      [198, 42],
      [329, 32],
      [339, -84],
      [310, -97],
      [163, -33],
      [84, -22],
    ],
    4,
  );
  b.block(grip, 0, -30, 330, 62, 132, 21, 5, [-0.07]);
  b.panel(
    black,
    0,
    61,
    [
      [-29, -38],
      [34, -38],
      [62, -142],
      [8, -151],
    ],
    3,
  );
  b.drum(iron, 0, 1, -kit.reach + 64, 16, 15, 139, along);
  b.block(walnut, 0, -9, -289, 81, 66, 182, 10);
  b.block(black, 0, 20, -285, 76, 32, 183, 6);
  drive.block(iron, 0, 39, -69, 66, 25, 333, 9);
  b.block(oxide, 0, 50, -76, 55, 10, 307, 2);
  for (let i = 0; i < 19; i++) b.block(black, 0, 54, -218 + i * 12, 52, 7, 7, 1);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) b.block(oxide, s * 38, 18, -359 + i * 18, 3, 15, 11, 1);
    for (const z of [-369, -208]) b.block(iron, s * 40, -4, z, 6, 68, 15, 2);
    for (const z of [-156, -91, -43, 55]) stud(b, s * 39, 1, z, 5);
    b.block(black, s * 39, 18, -58, 3, 18, 179, 1);
    drive.block(oxide, s * 41, 17, 27, 6, 15, 74, 2);
    b.mark('emblem', white, s * 40, -17, 32, 34, 13, (s * PI) / 2);
    for (let i = 0; i < 4; i++) core.block(black, s * 28, -11, -25 + i * 16, 3, 108, 8, 1, [-0.19]);
  }
  for (let i = 0; i < 3; i++) b.block(canvas, 0, -6, -266 - i * 15, 84, 78, 14, 4, [0.07]);
  core.panel(
    oxide,
    0,
    53,
    [
      [-41, 52],
      [51, 52],
      [46, -25],
      [25, -90],
      [-64, -69],
      [-43, -9],
    ],
    3,
  );
  core.block(black, 0, -80, -19, 60, 11, 97, 2, [0.22]);
  drive.plate(oxide, 96, 9, chamfer(0, 31, 57, 37, 7), 2);
  rivets(drive, 103, 21, 30);
}

export function aperture(index, grow = 0) {
  if (index === 0) return chamfer(0, 0, 66 + grow * 2, 46 + grow * 2, 7 + grow * 0.35);
  if (index === 2) return ring(0, 0, 44 + grow);
  const x = 43.5 + grow,
    y = 28.5 + grow;
  return [
    [-x + 10, -y],
    [x - 10, -y],
    [x - 4, -y + 6],
    [x, y - 11],
    [x - 10, y],
    [-x + 10, y],
    [-x, y - 11],
    [-x + 4, -y + 6],
  ];
}

function rimArt(b, kit, index) {
  const {
    height: y,
    depth: z,
    window: [w, h],
    trim,
  } = kit;
  const outline = (d) => aperture(index, d).map(([x, v]) => [x, v + y]);
  const rim = (c, offset, thickness, inner, outer, bevel) =>
    b.plate(c, z + offset, thickness, outline(outer), bevel, [outline(inner)]);
  const base = [41, 52, 57][index];
  const half = [6, 16, 28][index];
  b.block(black, 0, base, z, 64, 11, 2 * half + 36, 3);
  b.block(iron, 0, base + 6, z, 67, 7, 2 * half + 26, 1.2);
  b.plate(
    black,
    z,
    2 * half + 8,
    [
      [-30, base + 6],
      [30, base + 6],
      [w / 2 + 3, y - h / 2 + 3],
      [w / 2 - 7, y - h / 2 + 3],
      [w / 2 - 12, y - h / 2 - 2],
      [-w / 2 + 12, y - h / 2 - 2],
      [-w / 2 + 7, y - h / 2 + 3],
      [-w / 2 - 3, y - h / 2 + 3],
    ],
    1,
  );
  rim(black, 0, half * 2, 0, index === 0 ? 4 : 8, 0.8);
  rim(iron, half + 1, 2, 0.4, index === 0 ? 4 : 7, 0.3);
  rim(oxide, half + 2.6, 1, 1.3, index === 0 ? 3.2 : 5.5, 0.3);
  if (index === 2) {
    rim(iron, -21, 11, 1, 11, 1);
    rim(black, 18, 7, 2, 11, 1);
    for (let i = 0; i < 40; i++) {
      const a = (i * PI) / 20;
      b.block(iron, sin(a) * 55, y + cos(a) * 55, z + 18, 4, 3, 8, 0, [0, 0, -a]);
    }
    b.drum(iron, -55, y, z, 15, 15, 13, across, false, 20);
    b.drum(oxide, -62, y, z, 14, 14, 4, across, false, 20);
    b.drum(black, -65, y, z, 11, 11, 4, across, false, 12);
    stud(b, -67, y, z, 5);
  } else {
    for (const s of [-1, 1]) {
      b.block(iron, s * (w / 2 + 3), y - 8, z, 7, 29, half * 2 + 6, 1.5, [0, 0, -s * 0.115]);
      b.block(trim, s * (w / 2 + 4), y - 9, z + half + 4, 3, 16, 1);
      stud(b, s * (w / 2 + 7), y - 9, z, 4);
      if (index === 1) {
        b.panel(
          parker,
          s * (w / 2 + 8),
          5,
          [
            [z - 21, y - 17],
            [z - 16, y + 5],
            [z + 14, y + 9],
            [z + 18, y - 21],
          ],
          1,
        );
        b.mark('mesh', white, s * (w / 2 + 12), y - 6, z, 24, 12, (s * PI) / 2);
      }
    }
    b.block(trim, 0, y + h / 2 + 4, z, 26, index === 0 ? 2 : 5, half * 2, 1);
  }
  rivets(b, z + half + 14, 26, base + 6);
}

export function shell(parent, index) {
  const kit = designs[index];
  const frame = joint(parent, 'frame', 0, -kit.height, -kit.depth);
  const body = batch(frame, true);
  const drive = batch(joint(frame, 'drive'), true);
  const core = batch(joint(frame, 'core', ...kit.core), true);
  kit.build(body, drive, core, kit);
  rimArt(body, kit, index);
  body.finish();
  drive.finish();
  core.finish();
  joint(frame, 'tip', 0, 0, -kit.reach - 24);
  joint(frame, 'eject', index === 0 ? 39 : 54, 22, -30);
  return frame;
}
