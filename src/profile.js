const key = 'alpha-one-v1';
const defaults = {
  map: 0,
  difficulty: 1,
  volume: 65,
  muted: false,
  sensitivity: 50,
  quality: 1,
  rating: 0,
  wins: 0,
  matches: 0,
  kills: 0,
  deaths: 0,
  rescues: 0,
  history: [],
};

const validIndex = (i) => [0, 1, 2].includes(i);
function validMatch(m) {
  return (
    validIndex(m?.map) &&
    validIndex(m.difficulty) &&
    Number.isInteger(m.delta) &&
    Array.isArray(m.score) &&
    m.score.length === 2 &&
    m.score.every(Number.isInteger)
  );
}

export function load(storage) {
  const profile = { ...defaults, history: [] };
  try {
    const data = JSON.parse((storage ?? localStorage).getItem(key));
    if (!data) return profile;
    for (const name of ['map', 'difficulty', 'quality'])
      if (validIndex(data[name])) profile[name] = data[name];
    for (const name of ['rating', 'wins', 'matches', 'kills', 'deaths', 'rescues', 'volume', 'sensitivity']) {
      const value = data[name];
      if (Number.isSafeInteger(value) && value >= 0) profile[name] = value;
    }
    profile.volume = Math.min(100, profile.volume);
    profile.sensitivity = Math.max(1, Math.min(100, profile.sensitivity));
    profile.muted = data.muted === true;
    if (Array.isArray(data.history)) profile.history = data.history.filter(validMatch).slice(0, 5);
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

export function record(profile, match, rescues) {
  const { player, score, difficulty, winner } = match;
  const won = winner === 0;
  const before = profile.rating;
  const outcome = won ? [16, 25, 36][difficulty] : [-18, -14, -10][difficulty];
  const contribution = Math.min(10, player.kills + rescues * 4 + Math.floor(player.assists / 2));
  profile.rating = Math.max(0, before + outcome + contribution);
  profile.matches++;
  if (won) profile.wins++;
  profile.kills += player.kills;
  profile.deaths += player.deaths;
  profile.rescues += rescues;
  const result = { map: profile.map, score: [...score], difficulty, delta: profile.rating - before };
  profile.history = [result, ...profile.history.slice(0, 4)];
  return result;
}
