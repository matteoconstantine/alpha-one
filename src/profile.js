import { maps } from './maps.js';

const key = 'open-strike-v1';
// Saves written before the game was renamed. Moved to `key` on first load.
const legacyKey = 'alpha-one-v1';
// Earlier builds persisted array positions. Resolve them once, before looking
// at the playable roster: slot 1 used to be the docks, not Sunfall.
const legacyMaps = ['blackridge', 'port-ember', 'sunfall'];
const mapId = (value) => (Number.isInteger(value) ? legacyMaps[value] : value);
const playable = (id) => maps.find((map) => map.id === id);
export const locationName = (id) => (id === 'port-ember' ? 'Port Ember' : playable(id)?.name);
const defaults = {
  map: maps[0].id,
  difficulty: 1,
  mode: 'rescue',
  role: 'defend',
  volume: 65,
  music: 40,
  effects: 85,
  muted: false,
  sensitivity: 50,
  fov: 71,
  steady: false,
  invert: false,
  contrast: false,
  rating: 0,
  wins: 0,
  matches: 0,
  kills: 0,
  deaths: 0,
  rescues: 0,
  plants: 0,
  defuses: 0,
  history: [],
};

const validDifficulty = (i) => [0, 1, 2].includes(i);
export const assignments = ['rescue', 'attack', 'defend'];

// Keep only the best win for each assignment, independently of the five
// most recent matches. A medal is the difficulty index, not the player's rank.
function award(profile, { map, role, score, difficulty }) {
  if (score[0] !== 4 || score[1] >= 4 || !playable(map)) return;
  const key = `${map}/${role}`;
  profile.medals[key] = Math.max(difficulty, profile.medals[key] ?? -1);
}

function validMatch(m) {
  return (
    locationName(mapId(m?.map)) &&
    validDifficulty(m.difficulty) &&
    Number.isInteger(m.delta) &&
    Array.isArray(m.score) &&
    m.score.length === 2 &&
    m.score.every(Number.isInteger)
  );
}

function read(store) {
  const current = store.getItem(key);
  if (current != null) return current;
  const legacy = store.getItem(legacyKey);
  if (legacy != null) {
    try {
      store.setItem(key, legacy);
      store.removeItem(legacyKey);
    } catch {
      /* Keep the old entry if it cannot be moved. */
    }
  }
  return legacy;
}

export function load(storage) {
  const profile = { ...defaults, medals: {}, history: [] };
  try {
    const data = JSON.parse(read(storage ?? localStorage));
    if (!data) return profile;
    profile.map = playable(mapId(data.map))?.id ?? defaults.map;
    if (validDifficulty(data.difficulty)) profile.difficulty = data.difficulty;
    if (data.mode === 'defusal') profile.mode = 'defusal';
    if (data.role === 'attack') profile.role = 'attack';
    for (const name of [
      'rating',
      'wins',
      'matches',
      'kills',
      'deaths',
      'rescues',
      'plants',
      'defuses',
      'volume',
      'music',
      'effects',
      'sensitivity',
      'fov',
    ]) {
      const value = data[name];
      if (Number.isSafeInteger(value) && value >= 0) profile[name] = value;
    }
    profile.volume = Math.min(100, profile.volume);
    profile.music = Math.min(100, profile.music);
    profile.effects = Math.min(100, profile.effects);
    profile.sensitivity = Math.max(1, Math.min(100, profile.sensitivity));
    profile.fov = Math.max(60, Math.min(90, profile.fov));
    profile.muted = data.muted === true;
    profile.steady = data.steady === true;
    profile.invert = data.invert === true;
    profile.contrast = data.contrast === true;
    // Saves before the mode selector only contained rescue matches.
    if (Array.isArray(data.history))
      profile.history = data.history
        .filter(validMatch)
        .slice(0, 5)
        .map(({ map, score, difficulty, delta, mode, role }) => ({
          map: mapId(map),
          score,
          difficulty,
          delta,
          mode: mode === 'defusal' ? mode : 'rescue',
          role: mode === 'defusal' ? (role === 'attack' ? 'attack' : 'defend') : 'rescue',
        }));
    for (const { id } of maps) {
      for (const role of assignments) {
        const key = `${id}/${role}`;
        const medal = data.medals?.[key];
        if (validDifficulty(medal)) profile.medals[key] = medal;
      }
    }
    for (const m of profile.history) award(profile, m);
  } catch {
    /* Storage is optional in private browsing. */
  }
  return profile;
}

export function save(profile, storage) {
  try {
    (storage ?? localStorage).setItem(key, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export const ranks = ['Rookie', 'Corporal', 'Sergeant', 'Lieutenant', 'Captain', 'Major', 'Colonel'];
export function rank(rating) {
  const level = Math.min(ranks.length - 1, Math.floor(rating / 100));
  return { name: ranks[level], level, next: ranks[level + 1], progress: rating - level * 100 };
}

export function record(profile, match) {
  const { player, score, difficulty, winner, mode, role } = match;
  const won = winner === 0;
  const before = profile.rating;
  const outcome = won ? [16, 25, 36][difficulty] : [-18, -14, -10][difficulty];
  const objectives = player.rescues + player.plants + player.defuses;
  const contribution = Math.min(10, player.kills + objectives * 4 + Math.floor(player.assists / 2));
  profile.rating = Math.max(0, before + outcome + contribution);
  profile.matches++;
  if (won) profile.wins++;
  for (const name of ['kills', 'deaths', 'rescues', 'plants', 'defuses']) profile[name] += player[name];
  const result = {
    map: match.map?.id ?? profile.map,
    mode,
    role,
    score: [...score],
    difficulty,
    delta: profile.rating - before,
  };
  profile.history = [result, ...profile.history.slice(0, 4)];
  if (won) award(profile, result);
  return result;
}
