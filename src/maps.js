// Horizontal coordinates in metres, measured from the north-west corner.
const block = (kind, x, z, w, d, h) => ({ x, z, w, d, h, kind });
const points = (...pairs) => pairs.map(([x, z]) => ({ x, z }));
const crate = (x, z, h = 1.42) => block('crate', x, z, 1.8, 1.8, h);
const plant = (x, z, w, d, h, name) => ({ ...block('plant', x, z, w, d, h), name });
const villa = (x, z, w, d, h) => block('villa', x, z, w, d, h);
const garden = (x, z, w, d, h = 1) => block('garden', x, z, w, d, h);

// Cut a street entrance and a side exit into one corner of a building.
// Keep the rear wall continuous: the shortcut turns through the room, it
// doesn't open a new sightline straight through to the next courtyard.
function cornerShop(shell, { span, depth, y, entry, opening, side = 1 }) {
  const { x, z, w, d, h } = shell;
  const front = z + d / 2;
  const edge = x + (side * w) / 2;
  const center = edge - (side * span) / 2;
  const ceiling = { x: center, z: front - depth / 2, w: span, d: depth, y };
  const jamb = (span - entry) / 2;
  const reveal = 0.34;
  const wing = depth - opening - reveal;
  const sideDoor = { x: edge, z: front - reveal - opening / 2 };
  const blocks = [
    block('wall', x - (side * span) / 2, z, w - span, d, h),
    block('wall', center, z - depth / 2, span, d - depth, h),
    ...[-1, 1].map((k) =>
      block('wall', center + (k * (span - jamb)) / 2, front - reveal / 2, jamb, reveal, h),
    ),
    block('counter', edge - side * (span - 0.48), ceiling.z, 0.96, depth * 0.6, 1.15),
  ];
  if (wing > 0.01)
    blocks.push(block('wall', edge - (side * reveal) / 2, front - depth + wing / 2, reveal, wing, h));
  return { shell: { ...shell, side, entry, opening, sideDoor }, ceiling, blocks };
}

const workshop = cornerShop(plant(12, 29, 11, 8, 5.4), {
  span: 6.6,
  depth: 6.6,
  y: 3.35,
  entry: 3.2,
  opening: 2.6,
});
const market = cornerShop(villa(12, 35, 13, 7, 4.5), {
  span: 7.4,
  depth: 5.8,
  y: 3.25,
  entry: 3.3,
  opening: 2.8,
});

// Replace a solid footprint with four masonry runs. Doors are [centre along
// x or z, clear width] in world metres; the facade builder reads them too.
function throughHall(shell, y, doors, fittings) {
  const { x, z, w, d, h } = shell;
  const blocks = [];
  const reveal = 0.4;
  function run(door, start, end, wall) {
    const segment = (a, b) => blocks.push(wall((a + b) / 2, b - a));
    if (!door) return segment(start, end);
    const [center, width] = door;
    segment(start, center - width / 2);
    segment(center + width / 2, end);
  }
  for (const s of [-1, 1]) {
    const u = x + (s * (w - reveal)) / 2;
    const v = z + (s * (d - reveal)) / 2;
    run(s > 0 ? doors.south : doors.north, x - w / 2, x + w / 2, (a, b) =>
      block('masonry', a, v, b, reveal, h),
    );
    run(s > 0 ? doors.east : doors.west, z - d / 2 + reveal, z + d / 2 - reveal, (a, b) =>
      block('masonry', u, a, reveal, b, h),
    );
  }
  return { shell: { ...shell, doors, reveal }, ceiling: { x, z, w, d, y }, blocks: [...blocks, ...fittings] };
}

// Bypass the exposed pipe bridge via the pump floor. The rotor enclosure
// splits the flank in two and screens the lower yard from the north gate.
const pump = throughHall(
  plant(36, 40, 10, 14, 8, 'PUMP HOUSE'),
  4.3,
  { south: [34, 3.2], north: [36.25, 3.2], west: [42, 2.8] },
  [block('generator', 35.35, 38.1, 4.2, 2.4, 2.5)],
);

// Cut from the fountain to either courtyard, not through to the hostage.
// A tiled kiosk and lower sales counter turn the angle between A and B.
const arcade = throughHall(
  villa(21, 17, 11, 7, 6.7),
  3.7,
  { west: [15.65, 2.6], east: [18.2, 2.8], south: [22.5, 3.4] },
  [block('kiosk', 19.25, 15.3, 2.55, 2.8, 3.7), block('stall', 19.25, 17.1, 2.55, 0.8, 1.13)],
);

export const maps = [
  {
    id: 'blackridge',
    name: 'Blackridge',
    climate: 'Temperate',
    district: 'Alpine waterworks',
    width: 46,
    depth: 56,
    spawn: points([22, 50], [19, 46], [25, 46.5], [16, 49], [28, 49]),
    enemySpawn: points([13, 6], [19, 4], [24, 9], [30, 6], [36, 10]),
    hostage: { x: 23, z: 5 },
    exit: { x: 22, z: 52 },
    sites: [
      { id: 'A', x: 8, z: 21 },
      { id: 'B', x: 34, z: 24 },
    ],
    shop: workshop.shell,
    hall: pump.shell,
    ceilings: [
      { ...workshop.ceiling, name: 'Tram depot' },
      { ...pump.ceiling, name: 'Pump house' },
    ],
    blocks: [
      // Lower yard and the pump hall
      plant(6, 46, 12, 11, 7, 'STORES'),
      crate(16, 44),
      block('baffle', 27, 45, 5, 1, 1.1),
      ...pump.blocks,
      crate(43, 51, 2.84),
      block('baffle', 6, 36, 6, 1, 1.25),
      crate(28, 35),
      // Split-level silhouettes around the pipe bridge
      ...workshop.blocks,
      block('tank', 24, 28, 6, 6, 4.25),
      crate(3, 25),
      block('baffle', 38, 28, 6, 1, 1.25),
      plant(42, 20, 8, 8, 5, 'FILTERS'),
      block('baffle', 16, 20, 6, 1, 1.1),
      // Intake buildings and upper yard
      plant(6, 12, 12, 9, 7, 'MILL'),
      crate(15, 12, 2.84),
      plant(29, 16, 10, 8, 7, 'TURBINES'),
      crate(21, 15),
      block('baffle', 19, 8, 4, 1, 1.17),
      plant(41, 5, 10, 8, 5.5, 'ADMIN'),
      crate(30, 3),
    ],
  },
  {
    id: 'sunfall',
    name: 'Sunfall',
    climate: 'Subtropical',
    district: 'Marina quarter',
    width: 44,
    depth: 54,
    spawn: points([22, 48], [19, 44], [25, 44], [16, 51], [28, 51]),
    enemySpawn: points([9.5, 4], [12, 7], [15, 4], [29, 6], [36, 4]),
    hostage: { x: 24, z: 5 },
    exit: { x: 22, z: 50 },
    sites: [
      { id: 'A', x: 12.5, z: 15 },
      { id: 'B', x: 35, z: 19.5 },
    ],
    shop: market.shell,
    hall: arcade.shell,
    ceilings: [
      { ...market.ceiling, name: 'Market' },
      { ...arcade.ceiling, name: 'Arcade' },
    ],
    blocks: [
      // Promenade
      villa(5, 48, 10, 12, 6.7),
      garden(15, 45, 3, 6),
      villa(35, 44, 11, 10, 7.1),
      garden(27, 41, 3, 2),
      ...market.blocks,
      garden(3, 38, 4, 1.5, 1.25),
      garden(37, 35, 6, 2),
      // Hotel and central plaza
      villa(39, 26.75, 10, 8.5, 8.4),
      block('fountain', 23, 29, 5, 5, 1),
      villa(5, 25, 10, 6, 6.9),
      garden(14, 25, 2, 5, 1.28),
      garden(30, 23, 2, 3),
      ...arcade.blocks,
      garden(7, 18, 7, 2),
      // Rear courtyards
      villa(4, 10, 7, 5, 4.5),
      garden(13, 11, 2, 2),
      villa(35, 12.5, 9, 8, 4.8),
      garden(23, 9, 6, 1.6, 1.25),
      villa(21, 2, 7, 4, 7.2),
      garden(42, 7, 2, 2),
    ],
  },
];

// Visual backdrops only. Keep the district beyond each playable site separate
// from its blocks: these footprints have no collision or navigation role.
const tower = (x, z, w, d, h, style) => ({ x, z, w, d, h, style });
export const skylines = {
  blackridge: [
    // Mill and hillside apartments around the spillway
    tower(-17, -5, 11, 8, 24, 'mill'),
    tower(-7, -16, 7, 7, 15, 'lodge'),
    tower(12, -18, 10, 9, 18, 'mill'),
    tower(22, -23, 8, 8, 21, 'mill'),
    tower(29, -16, 7, 7, 14, 'lodge'),
    tower(42, -19, 10, 8, 19, 'mill'),
    tower(61, -3, 9, 10, 17, 'lodge'),
    tower(66, 8, 8, 10, 19, 'mill'),
    tower(62, 40, 10, 13, 26, 'mill'),
    tower(45, 65, 11, 9, 13, 'lodge'),
    tower(35, 72, 7, 9, 16, 'lodge'),
    tower(6, 68, 13, 8, 19, 'mill'),
    tower(-17, 49, 9, 7, 15, 'lodge'),
    tower(-22, 21, 8, 12, 16, 'lodge'),
  ],
  sunfall: [
    // Leave a break in the hotels for the observation wheel and the marina
    tower(-28, -11, 11, 8, 21, 'terrace'),
    tower(14, -23, 10, 8, 23, 'terrace'),
    tower(28, -25, 11, 10, 36, 'deco'),
    tower(40, -21, 9, 8, 28, 'terrace'),
    tower(52, -25, 11, 9, 16, 'terrace'),
    tower(63, -18, 9, 8, 26, 'deco'),
    tower(75, 2, 9, 14, 19, 'terrace'),
    tower(72, 46, 9, 11, 24, 'deco'),
    tower(62, 59, 11, 9, 17, 'terrace'),
    tower(41, 76, 13, 9, 28, 'terrace'),
    tower(26, 80, 10, 10, 18, 'terrace'),
    tower(4, 78, 11, 8, 23, 'deco'),
    tower(-25, 51, 9, 12, 18, 'terrace'),
  ],
};
