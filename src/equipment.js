// Game balance values, shared by the simulation, shop and HUD.
export const WEAPONS = {
  pistol: {
    id: 'pistol',
    name: 'Service Pistol',
    price: 0,
    mag: 15,
    reserve: 45,
    reload: 1.45,
    interval: 0.25,
    damage: 25,
    spread: 0.006,
    kick: 0.011,
  },
  smg: {
    id: 'smg',
    name: 'Compact SMG',
    price: 1400,
    mag: 30,
    reserve: 90,
    reload: 1.85,
    interval: 0.1,
    damage: 19,
    spread: 0.012,
    kick: 0.008,
  },
  rifle: {
    id: 'rifle',
    name: 'Patrol Rifle',
    price: 2700,
    mag: 30,
    reserve: 90,
    reload: 2.1,
    interval: 0.14,
    damage: 32,
    spread: 0.007,
    kick: 0.013,
  },
};

export const ARMOR_PRICE = 600;
export const KIT_PRICE = 400;
const items = [...Object.values(WEAPONS), { id: 'armor', name: 'Kevlar vest', price: ARMOR_PRICE }];
const defenders = [...items, { id: 'kit', name: 'Defusal kit', price: KIT_PRICE }];

export const offers = (agent) => (agent.canBuyKit ? defenders : items);
export function owns(agent, id) {
  if (id === 'armor') return agent.armor === 100;
  if (id === 'kit') return agent.kit;
  return agent.weapon === id || agent.backup?.weapon === id;
}

function full(id) {
  const { mag, reserve } = WEAPONS[id];
  return { weapon: id, ammo: mag, reserve };
}

function carried({ weapon, ammo, reserve }) {
  return { weapon, ammo, reserve };
}

export function restock(a, canBuyKit) {
  const primary = a.alive && (a.weapon === 'pistol' ? a.backup?.weapon : a.weapon);
  a.armor = a.alive ? a.armor : 0;
  a.canBuyKit = canBuyKit;
  a.kit = !!(canBuyKit && a.alive && a.kit);
  a.backup = primary ? full('pistol') : null;
  Object.assign(a, full(primary || 'pistol'), { reload: 0, cooldown: 0, recoil: 0, ready: 0 });
}

export function purchase(a, id) {
  const item = offers(a).find((item) => item.id === id);
  if (!item || owns(a, id) || a.money < item.price) return false;
  a.money -= item.price;
  if (id === 'armor') a.armor = 100;
  else if (id === 'kit') a.kit = true;
  else {
    if (a.weapon === 'pistol') a.backup = carried(a);
    Object.assign(a, full(id));
  }
  return true;
}

export function switchSlot(a, slot) {
  if (!a.backup || slot !== (a.weapon === 'pistol' ? 1 : 2)) return false;
  const backup = carried(a);
  Object.assign(a, a.backup, { backup, reload: 0, flash: 0, recoil: 0, ready: 0.26, pendingShot: false });
  return true;
}

export function shop(a) {
  // Keep a mix of kits and armor on each defending squad even on round one.
  if (a.canBuyKit && a.id % 2) purchase(a, 'kit');
  purchase(a, 'rifle');
  if (a.weapon === 'pistol') purchase(a, 'smg');
  if (a.armor < 60) purchase(a, 'armor');
  if (a.canBuyKit) purchase(a, 'kit');
}
