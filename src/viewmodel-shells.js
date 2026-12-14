import { batch, joint } from './viewmodel-parts.js';

// Local artwork coordinates: +Y up, +Z towards the viewer. A single scale
// on the rig converts these to overlay units; none enter the simulation.
const { PI, cos, sin } = Math;
const across = [0, 0, PI / 2],
  along = [PI / 2],
  top = [-PI / 2];
const black = [0x13191e, 'polymer'],
  carbon = [0x333b40, 'weave'];
const iron = [0x474f56, 'metal'],
  silver = [0xacb5bc, 'metal'],
  brass = [0xd78a50, 'metal'];
const bone = 0xdadacf,
  blue = 0x405064,
  slate = 0x687581,
  sand = 0xbcad8d;
const orange = 0xf97126,
  lime = 0xb6da3e,
  aqua = 0x40bfda;
const dark = 0x0a0d10,
  white = 0xeff4ef;

export const designs = [
  {
    build: arc,
    lamp: 0xff811c,
    trim: orange,
    height: 78,
    depth: 19,
    reach: 210,
    palm: [-36, -85, 8],
    core: [-25, -32, -65],
    window: [66, 46],
  },
  {
    build: vektor,
    lamp: 0xbdff46,
    trim: lime,
    height: 99,
    depth: 29,
    reach: 352,
    palm: [-38, -75, -194],
    core: [-24, -39, -132],
    window: [87, 57],
  },
  {
    build: atlas,
    lamp: 0x29edff,
    trim: aqua,
    height: 122,
    depth: 42,
    reach: 487,
    palm: [-47, -75, -273],
    core: [-24, -50, -119],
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

function spine(b, y, start, count, width, trim) {
  const length = count * 14,
    z = start - length / 2;
  b.block(iron, 0, y, z, width - 8, 5, length, 1);
  b.block(black, 0, y + 2, z, width - 13, 5, length - 3);
  for (let i = 0; i < count; i++) {
    b.plate(i === count - 2 ? trim : carbon, start - 7 - 14 * i, 7, chamfer(0, y + 5, width, 6, 2), 0.7);
  }
}

function nose(b, kit, radius, sides) {
  const z = -kit.reach;
  const rings = [
    [iron, 49, radius - 4, 52],
    [brass, 28, radius - 2, 7],
    [black, 18, radius, 14],
    [kit.lamp, 10, radius - 1, 2],
    [iron, 4, radius, 9],
  ];
  for (const [c, d, r, h] of rings) b.drum(c, 0, 0, z + d, r, r, h, along, false, sides);
  for (let i = 0; i < sides; i++) {
    const a = (i * PI * 2) / sides;
    b.block(carbon, sin(a) * radius, cos(a) * radius, z + 18, 5, 4, 9, 0, [0, 0, -a]);
  }
}

// Pearl shell, floating amber shroud, open halo and a round ceramic inlay.
function arc(b, drive, core, kit) {
  b.panel(
    black,
    0,
    52,
    [
      [-165, 20],
      [58, 19],
      [63, -25],
      [31, -55],
      [43, -121],
      [-16, -129],
      [-32, -61],
      [-108, -40],
      [-160, -37],
    ],
    3,
  );
  b.panel(
    carbon,
    0,
    57,
    [
      [-168, -22],
      [-123, -22],
      [-58, -31],
      [-33, -50],
      [-86, -46],
      [-163, -33],
    ],
    1,
  );
  drive.panel(
    iron,
    0,
    61,
    [
      [-171, -17],
      [-171, 16],
      [-152, 29],
      [51, 29],
      [64, 16],
      [64, -16],
    ],
    2,
  );
  drive.panel(
    bone,
    0,
    59,
    [
      [-165, 18],
      [-145, 34],
      [45, 34],
      [62, 19],
      [54, 12],
      [-164, 13],
    ],
    2,
  );
  const slots = [];
  for (let i = 0; i < 5; i++) {
    const z = -155 + i * 11;
    slots.push([
      [z, -4],
      [z + 8, -4],
      [z + 14, 16],
      [z + 6, 16],
    ]);
  }
  for (const s of [-1, 1]) {
    drive.block(dark, s * 33, 5, -126, 3, 27, 64);
    drive.block(kit.lamp, s * 35, 7, -126, 1, 3, 57);
    drive.panel(
      bone,
      s * 36,
      2.5,
      [
        [-166, -15],
        [-166, 14],
        [-149, 26],
        [45, 26],
        [62, 12],
        [62, -10],
        [40, -21],
        [10, -21],
        [-6, -11],
        [-99, -11],
        [-109, -17],
      ],
      0.65,
      slots,
    );
    drive.panel(
      orange,
      s * 38,
      1.5,
      [
        [8, -21],
        [17, -21],
        [30, 26],
        [21, 26],
      ],
      0.35,
    );
    for (let i = 0; i < 3; i++) {
      drive.block(black, s * 38, 6, 29 + i * 8, 2, 32, 4, 0, [0.26]);
    }
    drive.block(brass, s * 25, 33, -53, 5, 5, 139, 1);
    drive.mark('ARC–9', white, s * 38.2, 9, -50, 68, 22, (s * PI) / 2);
    stud(drive, s * 38, 17, -92);
    stud(drive, s * 38, 15, -6);
    stud(drive, s * 38, -7, 53, 3.5);
    b.drum(black, s * 30, -31, 16, 18, 18, 8, across);
    b.drum(brass, s * 35, -31, 16, 15, 15, 4, across);
    b.drum(iron, s * 38, -31, 16, 12, 12, 3, across);
    b.drum(kit.lamp, s * 40, -31, 16, 7, 7, 2, across, false, 8);
    b.drum(dark, s * 41, -31, 16, 4, 4, 2, across, false, 6);
  }
  drive.plate(black, 66, 7, chamfer(0, 0, 59, 52, 10), 1.5);
  drive.plate(iron, 71, 2, chamfer(0, 1, 49, 38, 6), 1);
  drive.plate(dark, 73, 1, chamfer(0, 1, 44, 33, 5), 0.5);
  drive.mark('09', orange, 0, 3, 74.2, 39, 25);
  for (let i = -1; i <= 1; i++) drive.block(kit.lamp, i * 10, -10, 74, 8, 1.6, 1);
  for (const s of [-1, 1]) {
    drive.block(iron, s * 24, 35, 16, 4, 3, 48);
    for (let i = 0; i < 4; i++) drive.block(silver, s * 14, 7 - i * 3, 74.4, 4, 1, 0.6);
  }
  rivets(drive, 70, 17, -21);
  spine(drive, 35, -34, 7, 32, orange);
  core.block(iron, 0, 0, 0, 32, 30, 66, 4);
  core.block(orange, -15, 1, 0, 5, 22, 60, 2);
  core.mark('hatch', orange, -18, 1, 0, 45, 10, -PI / 2);
  core.block(kit.lamp, 0, 0, 33, 21, 3, 2);
  nose(b, kit, 27, 12);
}

// Dark sweeping chassis, vented fins, split lime flashes and a spinning fan.
function vektor(b, drive, core, kit) {
  b.panel(
    black,
    0,
    70,
    [
      [-288, 26],
      [-119, 34],
      [126, 30],
      [135, -32],
      [108, -72],
      [30, -71],
      [11, -125],
      [-39, -129],
      [-64, -48],
      [-176, -51],
      [-224, -35],
      [-290, -26],
    ],
    3,
  );
  b.panel(
    blue,
    0,
    79,
    [
      [-272, 12],
      [-247, 39],
      [-95, 39],
      [-61, 43],
      [103, 43],
      [132, 22],
      [103, -6],
      [53, -5],
      [24, 12],
      [-75, 12],
      [-103, -24],
      [-271, -25],
    ],
    2,
  );
  b.panel(
    carbon,
    0,
    76,
    [
      [26, -34],
      [57, -14],
      [114, -14],
      [126, -28],
      [106, -62],
      [39, -62],
    ],
    2,
  );
  const holes = [];
  for (let i = 0; i < 6; i++) {
    const z = -247 + 22 * i;
    holes.push([
      [z - 7, -8],
      [z + 4, -8],
      [z + 18, 23],
      [z + 7, 23],
    ]);
  }
  for (const s of [-1, 1]) {
    b.block(dark, s * 41, 5, -186, 3, 38, 148);
    b.block(kit.lamp, s * 43, 10, -186, 2, 3, 148);
    b.panel(
      iron,
      s * 46,
      5,
      [
        [-267, -22],
        [-267, 13],
        [-246, 33],
        [-100, 33],
        [-126, -22],
      ],
      1,
      holes,
    );
    b.panel(
      lime,
      s * 50,
      2,
      [
        [-129, -21],
        [-117, -21],
        [-91, 33],
        [-103, 33],
      ],
      0.5,
    );
    b.panel(
      carbon,
      s * 43,
      4,
      [
        [-106, -15],
        [-80, 35],
        [94, 35],
        [111, 21],
        [89, 1],
        [46, 1],
        [29, 16],
        [-61, 16],
        [-83, -15],
      ],
      1,
    );
    b.panel(
      lime,
      s * 47,
      1,
      [
        [35, 11],
        [47, 1],
        [62, 1],
        [46, 19],
        [35, 34],
        [23, 34],
      ],
      0.4,
    );
    b.block(iron, s * 42, -18, 78, 10, 25, 66, 3);
    b.mark('VEKTOR', white, s * 47.5, -18, 78, 58, 19, (s * PI) / 2);
    b.mark('mesh', slate, s * 40.3, -47, 78, 56, 17, (s * PI) / 2);
    b.mark('serial', slate, s * 46.5, 25, -31, 55, 12, (s * PI) / 2);
    stud(b, s * 46, 25, -70, 5);
    stud(b, s * 46, 21, 90);
    stud(b, s * 49, 16, -249, 3);
    b.block(silver, s * 31, 41, -177, 5, 4, 147, 1);
    for (let i = 0; i < 6; i++) {
      b.block(i === 0 ? lime : iron, s * 33, 45, 63 + i * 8, 9, 5, 5, 0, [0, 0, -s * 0.32]);
    }
  }
  // Recessed radial motif; the colored vanes turn independently of the housing.
  b.drum(black, -40, 0, 0, 34, 34, 16, across, false, 24);
  b.drum(silver, -49, 0, 0, 30, 30, 4, across, false, 24);
  b.drum(dark, -51, 0, 0, 28, 28, 2, across, false, 24);
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    drive.block(i % 4 === 0 ? lime : iron, -54, 18 * cos(a), 18 * sin(a), 5, 17, 5, 0, [a + 0.32]);
  }
  drive.drum(iron, -55, 0, 0, 13, 13, 6, across, false, 10);
  drive.drum(kit.lamp, -59, 0, 0, 9, 9, 2, across, false, 10);
  drive.drum(black, -61, 0, 0, 6, 6, 3, across, false, 6);
  b.plate(iron, 131, 7, chamfer(0, -7, 74, 71, 14), 2);
  b.plate(black, 137, 5, chamfer(0, -8, 65, 66, 14), 1);
  b.plate(carbon, 141, 2, chamfer(0, -7, 51, 47, 10), 1);
  for (const s of [-1, 1]) {
    b.block(lime, s * 9, -5, 144, 6, 25, 2, 0, [0, 0, -s * 0.74]);
    b.block(kit.lamp, s * 9, 5, 144, 2, 23, 2, 0, [0, 0, -s * 0.74]);
    b.block(kit.lamp, s * 27, -12, 141, 2, 15, 2);
  }
  rivets(b, 141, 20, 16);
  spine(b, 41, -66, 13, 46, lime);
  b.block(black, 0, 45, 85, 46, 3, 32, 1);
  b.block(iron, 0, 46, 85, 42, 4, 28, 1);
  b.mark('hatch', lime, 0, 48.2, 85, 36, 14, top);
  core.panel(
    black,
    0,
    55,
    [
      [-32, 13],
      [40, 13],
      [22, -46],
      [-16, -46],
    ],
    2,
  );
  core.panel(
    blue,
    -28,
    5,
    [
      [-31, 8],
      [32, 8],
      [18, -39],
      [-15, -39],
    ],
    1,
  );
  core.mark('chevron', lime, -32.2, -11, 1, 35, 13, -PI / 2);
  core.block(kit.lamp, 0, -43, 0, 57, 3, 31);
  nose(b, kit, 33, 8);
}

// Long two-tone exoshell with perforated cheek plates and a heavy moving collar.
function atlas(b, drive, core, kit) {
  b.panel(
    black,
    0,
    78,
    [
      [-403, 24],
      [-135, 33],
      [145, 26],
      [155, -77],
      [48, -92],
      [22, -70],
      [13, -128],
      [-36, -122],
      [-56, -64],
      [-185, -63],
      [-227, -37],
      [-403, -23],
    ],
    3,
  );
  b.panel(
    blue,
    0,
    87,
    [
      [-197, -38],
      [-180, 46],
      [117, 46],
      [153, 16],
      [153, -42],
      [79, -42],
      [57, -25],
      [-38, -25],
      [-74, -50],
    ],
    3,
  );
  b.panel(
    iron,
    0,
    83,
    [
      [-395, -21],
      [-395, 22],
      [-369, 43],
      [-178, 43],
      [-151, -35],
    ],
    2,
  );
  const vents = [];
  for (let i = 0; i < 8; i++) {
    const z = -357 + i * 21;
    vents.push(chamfer(z, 22, 14, 17, 3), chamfer(z + 5, -4, 14, 17, 3));
  }
  for (const s of [-1, 1]) {
    b.block(dark, s * 43, 8, -278, 3, 52, 187);
    b.block(kit.lamp, s * 45, 24, -278, 2, 4, 179);
    b.block(brass, s * 45, -5, -278, 2, 9, 178);
    b.panel(
      sand,
      s * 49,
      4,
      [
        [-384, -16],
        [-384, 24],
        [-365, 39],
        [-191, 39],
        [-184, 20],
        [-184, -20],
        [-211, -27],
        [-371, -27],
      ],
      0.65,
      vents,
    );
    b.panel(
      iron,
      s * 47,
      6,
      [
        [-178, -12],
        [-180, 39],
        [-72, 39],
        [-55, 24],
        [-65, -27],
        [-160, -27],
      ],
      1,
    );
    b.panel(
      sand,
      s * 47,
      6,
      [
        [-57, 37],
        [105, 37],
        [121, 19],
        [83, -15],
        [-45, -15],
      ],
      1.4,
    );
    b.panel(
      brass,
      s * 52,
      2,
      [
        [-43, -15],
        [-34, -15],
        [-44, 37],
        [-53, 37],
      ],
      0.5,
    );
    b.mark('ATLAS', white, s * 52, 14, 16, 83, 26, (s * PI) / 2);
    b.block(black, s * 51, 29, -120, 4, 8, 82, 1);
    b.block(kit.lamp, s * 54, 29, -121, 1, 2, 67);
    b.block(brass, s * 49, -31, 8, 6, 5, 105);
    for (let i = 0; i < 5; i++) {
      b.block(silver, s * 53, -3, -155 + i * 16, 6, 31, 6, 1, [0.19]);
    }
    for (const z of [-376, -175, -67, 73]) stud(b, s * 52, 14, z, 4.5);
    b.drum(brass, s * 33, 42, -267, 4, 4, 204, along, false, 8);
    drive.panel(
      carbon,
      s * 46,
      9,
      [
        [65, -34],
        [101, 42],
        [127, 42],
        [156, 16],
        [156, -73],
        [123, -78],
        [92, -78],
      ],
      2,
    );
    for (let i = 0; i < 5; i++) {
      drive.block(i === 0 ? brass : iron, s * 53, -20, 93 + i * 13, 6, 87, 8, 1, [0.23]);
    }
    drive.block(kit.lamp, s * 52, 22, 126, 2, 5, 33);
  }
  drive.plate(black, 158, 7, chamfer(0, -22, 95, 105, 15), 2);
  drive.plate(iron, 164, 4, chamfer(0, -20, 82, 95, 14), 1);
  drive.plate(carbon, 168, 4, chamfer(0, -24, 65, 75, 11), 1);
  drive.mark('serial', slate, 0, -42, 171.2, 43, 12);
  drive.drum(black, 0, -4, 172, 23, 24, 5, along, false, 24);
  drive.drum(brass, 0, -4, 175, 20, 20, 3, along, false, 24);
  drive.drum(iron, 0, -4, 177, 17, 17, 3, along, false, 12);
  drive.drum(dark, 0, -4, 179, 13, 13, 2, along, false, 12);
  drive.plate(
    kit.lamp,
    181,
    1,
    [
      [-7, -8],
      [0, 3],
      [7, -8],
      [0, -4],
    ],
    0.3,
  );
  rivets(drive, 166, 30, 15);
  rivets(drive, 167, 28, -53);
  spine(b, 46, -43, 23, 50, brass);
  spine(drive, 47, 120, 3, 59, sand);
  drive.block(iron, 0, 36, 136, 69, 7, 43, 2, [0.64]);
  drive.block(black, 0, 39, 138, 56, 4, 32, 1, [0.64]);
  drive.mark('A // 01', sand, 0, 41, 139, 41, 16, [0.64 - PI / 2]);
  core.panel(
    iron,
    0,
    60,
    [
      [-48, 13],
      [44, 13],
      [35, -66],
      [-19, -72],
      [-37, -60],
    ],
    3,
  );
  core.panel(
    blue,
    -31,
    5,
    [
      [-41, 6],
      [36, 6],
      [27, -58],
      [-21, -58],
    ],
    1.5,
  );
  for (let i = 0; i < 4; i++) core.block(i === 2 ? kit.lamp : silver, -35, -7 - 12 * i, 0, 4, 4, 49);
  core.block(brass, 0, -65, 5, 64, 8, 52, 1);
  nose(b, kit, 29, 12);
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

function halo(b, kit, index) {
  const {
    height: y,
    depth: z,
    window: [w, h],
    lamp,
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
    carbon,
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
  rim(index === 2 ? brass : iron, half + 1, 2, 0.4, index === 0 ? 4 : 7, 0.3);
  rim(carbon, half + 2.6, 1, 1.3, index === 0 ? 3.2 : 5.5, 0.3);
  if (index === 2) {
    rim(iron, -21, 11, 1, 11, 1);
    rim(black, 18, 7, 2, 11, 1);
    // Fluted sapphire collar and cardinal registration marks.
    for (let i = 0; i < 40; i++) {
      const a = (i * PI) / 20;
      b.block(iron, sin(a) * 55, y + cos(a) * 55, z + 18, 4, 3, 8, 0, [0, 0, -a]);
      if (i % 5 === 0)
        b.block(i % 10 ? sand : aqua, sin(a) * 48, y + cos(a) * 48, z + 32, 2, 4, 1, 0, [0, 0, -a]);
    }
    b.drum(iron, -55, y, z, 15, 15, 13, across, false, 20);
    b.drum(brass, -62, y, z, 14, 14, 4, across, false, 20);
    b.drum(black, -65, y, z, 11, 11, 4, across, false, 12);
    stud(b, -67, y, z, 5);
  } else {
    for (const s of [-1, 1]) {
      b.block(iron, s * (w / 2 + 3), y - 8, z, 7, 29, half * 2 + 6, 1.5, [0, 0, -s * 0.115]);
      b.block(trim, s * (w / 2 + 4), y - 9, z + half + 4, 3, 16, 1);
      stud(b, s * (w / 2 + 7), y - 9, z, 4);
      if (index === 1) {
        b.panel(
          blue,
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
  for (const s of [-1, 1]) {
    b.block(lamp, s * 13, base + 5, z + half + 14, 9, 1.8, 2);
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
  halo(body, kit, index);
  body.finish();
  drive.finish();
  core.finish();
  joint(frame, 'tip', 0, 0, -kit.reach - 24);
  joint(frame, 'eject', index === 0 ? 39 : 54, 22, -30);
  return frame;
}
