// Horizontal coordinates in metres, measured from the north-west corner.
const block = (kind, x, z, w, d, h) => ({ x, z, w, d, h, kind });
const points = (...pairs) => pairs.map(([x, z]) => ({ x, z }));
const crate = (x, z, h = 1.42) => block('crate', x, z, 1.8, 1.8, h);
const plant = (x, z, w, d, h, name) => ({ ...block('plant', x, z, w, d, h), name });
const freight = (x, z, w, d, stacks = 1) => block('freight', x, z, w, d, 2.6 * stacks);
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
const dispatch = cornerShop(plant(32, 39, 11.5, 2.5, 5.2), {
  span: 5.9,
  depth: 2.2,
  y: 2.85,
  entry: 2.55,
  opening: 1.86,
  side: -1,
});
const market = cornerShop(villa(12, 35, 13, 7, 4.5), {
  span: 7.4,
  depth: 5.8,
  y: 3.25,
  entry: 3.3,
  opening: 2.8,
});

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
    ceilings: [workshop.ceiling],
    blocks: [
      // Lower yard and the pump hall
      plant(6, 46, 12, 11, 7, 'STORES'),
      crate(16, 44),
      block('baffle', 27, 45, 5, 1, 1.1),
      plant(36, 40, 10, 14, 8, 'PUMP HOUSE'),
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
    id: 'port-ember',
    name: 'Port Ember',
    climate: 'Temperate',
    district: 'North Sea docks',
    width: 48,
    depth: 56,
    spawn: points([23, 50], [20, 46], [26, 46], [13, 52], [33, 52]),
    enemySpawn: points([11, 5], [19, 10], [26, 5], [34, 7], [43, 6]),
    hostage: { x: 30, z: 4 },
    exit: { x: 23, z: 52 },
    sites: [
      { id: 'A', x: 11, z: 24.5 },
      { id: 'B', x: 30, z: 20 },
    ],
    shop: dispatch.shell,
    ceilings: [dispatch.ceiling],
    blocks: [
      // Quay-side loading apron
      plant(5, 47, 10, 14, 6, 'COLD STORE'),
      freight(16, 43, 2.5, 11.5, 2),
      crate(20, 44),
      freight(34, 47, 11.5, 2.5),
      freight(45, 43, 2.5, 11.5, 2),
      ...dispatch.blocks,
      crate(40, 40, 2.84),
      // East-west crossings between the stacks
      freight(8, 34, 11.5, 2.5),
      freight(21, 31, 2.5, 11.5),
      freight(28, 29, 2.5, 9, 2),
      block('baffle', 37, 33, 5, 1, 1.2),
      freight(42, 27, 11.5, 2.5, 2),
      crate(16, 28, 2.84),
      freight(6, 23, 2.5, 11.5, 2),
      freight(15, 20, 11.5, 2.5, 2),
      crate(24, 21),
      freight(35, 19, 2.5, 9),
      crate(40, 21),
      // Customs shed
      plant(43, 15, 10, 10, 7, 'CUSTOMS'),
      freight(26, 14, 9, 2.5),
      freight(14, 10, 2.5, 11.5),
      block('baffle', 5, 11, 4, 1, 1.2),
      freight(22, 6, 2.5, 8, 2),
      crate(30, 8, 2.84),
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
    ceilings: [market.ceiling],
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
      villa(21, 17, 11, 7, 6.7),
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
  'port-ember': [
    // Financial district across the bridge; shorter buildings at the water
    tower(-29, -29, 12, 10, 24, 'wharf'),
    tower(-17, -36, 8, 11, 36, 'glass'),
    tower(-8, -30, 8, 8, 17, 'mill'),
    tower(2, -29, 10, 8, 26, 'wharf'),
    tower(12, -39, 11, 10, 34, 'glass'),
    tower(14, -28, 7, 7, 20, 'wharf'),
    tower(23, -31, 8, 9, 43, 'glass'),
    tower(35, -28, 11, 8, 24, 'wharf'),
    tower(42, -38, 8, 9, 35, 'glass'),
    tower(51, -32, 7, 7, 19, 'mill'),
    tower(60, -31, 9, 9, 39, 'glass'),
    tower(71, -39, 10, 9, 30, 'wharf'),
    tower(85, 1, 9, 12, 28, 'wharf'),
    tower(82, 15, 9, 10, 22, 'mill'),
    tower(78, 62, 9, 9, 27, 'wharf'),
    tower(51, 83, 10, 9, 32, 'glass'),
    tower(40, 78, 9, 9, 21, 'wharf'),
    tower(28, 80, 10, 8, 25, 'mill'),
    tower(-9, 77, 12, 10, 23, 'wharf'),
    tower(-32, 54, 9, 11, 36, 'glass'),
    tower(-36, 42, 8, 8, 26, 'wharf'),
    tower(-33, 2, 8, 12, 18, 'mill'),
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
