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

export function load() {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (
      data &&
      [0, 1, 2].includes(data.map) &&
      [0, 1, 2].includes(data.difficulty) &&
      Array.isArray(data.history)
    )
      return { ...defaults, ...data };
  } catch {
    /* Storage is optional in private browsing. */
  }
  return { ...defaults };
}

export function save(profile) {
  try {
    localStorage.setItem(key, JSON.stringify(profile));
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
