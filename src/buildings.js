// Wall space keeps lettering and trim aligned on all four elevations.
// u points right to a viewer facing the wall; v points out of the wall.
export function facades(g, { x, z, w, d, doors }, draw) {
  for (const [nx, nz, side] of [
    [0, 1, 'south'],
    [1, 0, 'east'],
    [0, -1, 'north'],
    [-1, 0, 'west'],
  ]) {
    const length = nx ? d : w;
    const p = (u, y, v = 0) => [x + nx * (w / 2 + v) + nz * u, y, z + nz * (d / 2 + v) - nx * u];
    const part = (u, y, v, a, b, c, t, type) => g.box(...p(u, y, v), nx ? c : a, b, nx ? a : c, t, type);
    function rect(u, y, v, width, height) {
      const h = height / 2,
        l = u - width / 2,
        r = u + width / 2;
      return [p(l, y - h, v), p(r, y - h, v), p(r, y + h, v), p(l, y + h, v)];
    }
    function label(u, y, v, width, text, bg = '#293e40', fg = '#f4edcb') {
      g.sign(rect(u, y, v, width, width / 4), text, bg, fg);
    }
    let door;
    if (doors?.[side]) {
      const [center, width] = doors[side];
      door = { u: nx ? (z - center) * nx : (center - x) * nz, width };
    }
    draw({ length, part, p, label, rect, nx, nz, door });
  }
}

// Build the navigable shell from its collision runs. Start the upper
// storey at the exact shot-trace plane. Jamb trim sits outside each gap.
export function hall(g, map) {
  const { x, z, w, d, y } = map.ceilings[1];
  const { h, reveal } = map.hall;
  const arcade = map.id === 'sunfall';
  const finish = arcade ? 'stucco' : 'concrete';
  const paint = arcade ? 0xffe3b9 : 0xb7b5a6;
  const trim = arcade ? 0x246477 : 0x3c6465;
  for (const b of map.blocks) {
    if (b.kind === 'masonry') {
      g.box(b.x, y / 2, b.z, b.w, y, b.d, paint, finish);
      g.box(b.x, 0.38, b.z, b.w + 0.016, 0.76, b.d + 0.016, trim, finish);
    } else if (b.kind === 'kiosk' || b.kind === 'stall') {
      g.box(b.x, b.h / 2, b.z, b.w, b.h, b.d, b.kind === 'stall' ? 0x974b29 : trim, 'wood');
    } else if (b.kind === 'generator') {
      g.box(b.x, b.h / 2, b.z, b.w, b.h, b.d, 0x226269);
    }
  }
  g.box(x, (h + y) / 2, z, w, h - y, d, arcade ? 0xf0b677 : 0x557678, arcade ? 'stucco' : 'sheet');
  g.box(x, h, z, w + 0.34, 0.18, d + 0.34, arcade ? 0xffedce : 0x2e4146, finish);
  facades(g, map.hall, ({ part, door }) => {
    if (!door) return;
    const { u, width } = door;
    const color = arcade ? 0xfff0d2 : 0xed982c;
    for (const s of [-1, 1]) {
      const jamb = u + s * (width / 2 + 0.083);
      part(jamb, y / 2, -reveal / 2, 0.18, y, reveal + 0.15, color, arcade ? 'stone' : 'steel');
    }
    part(u, 0.011, -reveal / 2, width, 0.022, reveal + 0.36, 0xb4a286, 'stone');
  });
}

const tenants = {
  blackridge: {
    title: 'TRAM DEPOT',
    color: 0x435449,
    wall: 0xc9bc9f,
    paint: '#394d40',
    heading: 'Valley Line',
    list: [
      '01    River Walk      08:10',
      '02    Old Mill          08:25',
      '03    North Station  08:50',
      '04    Upper Dam     09:15',
    ],
  },
  sunfall: {
    title: 'MERCADO',
    color: 0x276859,
    wall: 0xffedc9,
    paint: '#1b5849',
    heading: 'Del día',
    list: [
      'Naranjas          1,80',
      'Limones           1,20',
      'Melocotones     2,40',
      'Tomates           1,90',
    ],
  },
};

// Painted timetable, corkboard notices and a wall clock share the site atlas.
function backWall(g, room, tenant) {
  const { x, z, d } = room;
  const back = z - d / 2;
  const box = (u, y, v, w, h, depth, c, type) => g.box(x + u, y, back + v, w, h, depth, c, type);
  const quad = (u, y, size, v) =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i, j]) => [x + u + (size * i) / 2, y + (size * j) / 2, back + v]);
  box(0, 1.75, 0.044, 1.75, 1.75, 0.088, 0x98693b, 'wood');
  g.stamp(quad(0, 1.75, 1.62, 0.093), 'timetable', 4, (c) => {
    c.fillStyle = tenant.paint;
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = '#fff3d7';
    c.font = 'italic bold 58px serif';
    c.fillText(tenant.heading, 40, 82, 415);
    c.font = '32px sans-serif';
    for (const [i, text] of tenant.list.entries()) {
      c.fillRect(34, 117 + i * 89, 444, 2);
      c.fillText(text, 42, 174 + i * 89, 420);
    }
  });
  box(-1.8, 1.59, 0.036, 1.38, 1.14, 0.072, 0x905d35, 'wood');
  for (let i = 0; i < 7; i++) {
    const u = -2.26 + 0.305 * (i % 4),
      y = 1.85 - Math.floor(i / 4) * 0.48 + 0.07 * g.rand();
    box(u, y, 0.08, 0.27, 0.39, 0.012, [0xe0b772, 0xd4cdbd, 0xadbdba][i % 3], 'stone');
    box(u, y + 0.16, 0.09, 0.028, 0.028, 0.015, 0x90251a);
    for (let j = 0; j < 6; j++) box(u, y + 0.08 - j * 0.035, 0.087, 0.19, 0.009, 0.003, 0x706858);
  }
  g.rod([x + 1.7, 2.07, back], [x + 1.7, 2.07, back + 0.08], 0.34, 0x292d2a, 0.34, 24);
  g.stamp(quad(1.7, 2.07, 0.62, 0.086), 'clock', 4, (c) => {
    c.translate(256, 256);
    c.fillStyle = '#eee7d6';
    c.beginPath();
    c.arc(0, 0, 249, 0, 2 * Math.PI);
    c.fill();
    c.fillStyle = '#302f26';
    for (let i = 0; i < 60; i++) {
      c.fillRect(-4, -233, 8, i % 5 ? 13 : 35);
      c.rotate(Math.PI / 30);
    }
    c.rotate(0.98);
    c.fillRect(-7, -183, 14, 204);
    c.rotate(-2);
    c.fillRect(-11, -131, 22, 161);
  });
}

function counter(g, b, tenant, market) {
  const { x, z, w, d, h } = b;
  g.box(x, h / 2, z, w - 0.05, h, d - 0.05, tenant.color, 'wood');
  g.box(x, h - 0.048, z, w, 0.096, d, 0xb49062, 'wood');
  for (let i = 0; i < d - 0.2; i += 0.19) {
    g.box(x, 0.55, z - d / 2 + 0.14 + i, w - 0.03, 0.94, 0.023, 0x513927, 'wood');
  }
  if (market) {
    // Shallow wooden trays of citrus, limes and tomatoes.
    for (let i = 0; i < 4; i++) {
      const center = z + 0.79 * (i - 1.5);
      g.box(x, h + 0.05, center, 0.76, 0.1, 0.72, 0x835126, 'wood');
      for (const s of [-1, 1]) {
        g.box(x + s * 0.37, h + 0.09, center, 0.028, 0.18, 0.73, 0xcfa15f, 'wood');
        g.box(x, h + 0.09, center + s * 0.35, 0.73, 0.18, 0.028, 0xcfa15f, 'wood');
      }
      for (let j = 0; j < 36; j++) {
        const tint = [0xe88228, 0xbfc441, 0xc4422b, 0xf2b716][i];
        g.instance(
          'stone',
          'sphere',
          tint,
          x + ((j % 6) - 2.5) * 0.11,
          h + 0.16 + g.rand() * 0.038,
          center + (Math.floor(j / 6) - 2.5) * 0.11,
          0.115,
          0.12,
          0.12,
        );
      }
    }
  } else {
    for (let i = 0; i < 6; i++)
      g.box(
        x - 0.1,
        h + 0.008 + i * 0.012,
        z - 0.25,
        0.48,
        0.012,
        0.34,
        i % 3 ? 0xe0d7b9 : 0x886144,
        'stone',
      );
    g.rod([x + 0.17, h, z + 0.29], [x + 0.17, h + 0.154, z + 0.29], 0.074, 0xe8dcc0);
    g.rod([x + 0.17, h + 0.153, z + 0.29], [x + 0.17, h + 0.156, z + 0.29], 0.061, 0x3e2a22);
    g.box(x + 0.24, h + 0.08, z + 0.29, 0.082, 0.072, 0.023, 0xe8dcc0);
  }
}

// Both doorways, the low counter and the ceiling use the same dimensions
// that navigation, hit tests and the overhead map see.
export function shop(g, map) {
  const room = map.ceilings[0],
    shell = map.shop,
    tenant = tenants[map.id];
  const { x, z, w, d, y } = room;
  const { side, h, entry, opening } = shell;
  const market = map.id === 'sunfall';
  const finish = market ? 'stucco' : 'stone';
  const { color, wall } = tenant;
  for (const b of map.blocks) {
    if (b.kind === 'wall') {
      g.box(b.x, b.h / 2, b.z, b.w, b.h, b.d, wall, finish);
      g.box(b.x, 0.41, b.z, b.w + 0.015, 0.82, b.d + 0.015, color, finish);
    } else if (b.kind === 'counter') counter(g, b, tenant, market);
  }
  g.box(x, (h + y) / 2, z, w, h - y, d, wall, finish);
  g.box(shell.x, h, shell.z, shell.w + 0.42, 0.18, shell.d + 0.42, color, 'wood');
  const front = z + d / 2;
  const { x: outer, z: sideZ } = shell.sideDoor;
  const lintel = y - 0.18;
  g.box(x, 0.012, front, entry, 0.024, 0.63, 0x877d68, 'stone');
  g.box(outer, 0.012, sideZ, 0.63, 0.024, opening, 0x877d68, 'stone');
  for (const s of [-1, 1]) {
    g.box(x + (s * entry) / 2, lintel / 2, front - 0.17, 0.13, lintel, 0.46, color, 'wood');
    g.box(outer, lintel / 2, sideZ + (s * opening) / 2, 0.44, lintel, 0.12, color, 'wood');
  }
  g.box(x, y - 0.09, front - 0.17, entry + 0.18, 0.18, 0.47, color, 'wood');
  g.box(outer, y - 0.09, sideZ, 0.46, 0.18, opening + 0.18, color, 'wood');
  for (let u = -w / 2 + 0.4; u < w / 2; u += 1.18)
    g.box(x + u, y - 0.058, z, 0.134, 0.125, d, 0x644935, 'wood');
  g.box(x, y - 0.14, z, 1.22, 0.14, 0.34, 0x393e3c);
  g.box(x, y - 0.22, z, 1.08, 0.03, 0.26, 0xffe8c1, 'light');
  backWall(g, room, tenant);

  facades(g, shell, ({ part, p, label, nx, nz, length }) => {
    if (nz === 1) {
      const center = x - shell.x;
      part(center, y + 0.53, 0.071, 3.45, 0.96, 0.14, color, 'wood');
      label(center, y + 0.53, 0.15, 3.36, tenant.title, tenant.paint, '#fff1c9');
      for (let i = -6; i <= 6; i++) {
        const u = center + i * 0.36,
          c = market && i % 2 ? 0xffefd0 : color;
        g.quad(
          p(u - 0.18, y + 0.02),
          p(u + 0.18, y + 0.02),
          p(u + 0.18, y - 0.2, 1.04),
          p(u - 0.18, y - 0.2, 1.04),
          c,
          finish,
        );
        part(u, y - 0.3, 1, 0.36, 0.21, 0.065, c, finish);
      }
      // Display window in the solid wing, beside the walk-through doorway.
      const u = (-side * w) / 2;
      part(u, 1.73, 0.064, 3.4, 1.84, 0.13, color, 'wood');
      for (let i = -1; i <= 1; i++) part(u + i * 1.06, 1.73, 0.145, 0.975, 1.61, 0.056, 0x354849, 'glass');
      part(u, 0.79, 0.12, 3.56, 0.13, 0.34, 0xf5e1bd, 'stone');
    } else if (nx !== side) {
      for (let u = -length / 2 + 1.14; u < length / 2 - 0.91; u += 2.44) {
        part(u, 1.89, 0.042, 1.84, 1.59, 0.09, color, 'wood');
        part(u, 1.89, 0.104, 1.65, 1.39, 0.041, 0x344548, 'glass');
        part(u, 1.89, 0.14, 0.055, 1.42, 0.045, 0xdecaaa, 'wood');
      }
    }
    if (h > 5)
      for (let u = -length / 2 + 0.82; u < length / 2 - 0.71; u += 1.48) {
        part(u, h - 0.69, 0.06, 1.3, 0.67, 0.13, color);
        part(u, h - 0.69, 0.14, 1.18, 0.55, 0.04, 0x657372, 'glass');
      }
  });
}
