import { angle, clamp, point } from './spatial.js';

const INTERVAL = 0.25;
const landmarks = new Set(['kill', 'escort', 'drop', 'pickup', 'plant', 'defuse']);
const stats = () => ({ shots: 0, hits: 0, kills: 0, headshots: 0, damage: 0 });

function snapshot(match, t) {
  const { agents, hostage, bomb } = match;
  return {
    t,
    agents: agents.map(({ id, x, z, yaw, hp }) => ({ id, x, z, yaw, hp })),
    hostage: hostage && { ...point(hostage), hp: hostage.hp },
    bag: bomb?.position && point(bomb.position),
    carrier: bomb?.carrier?.id,
    site: bomb?.site?.id,
  };
}

function clockEvent(t, e) {
  return { t, type: e.type, agent: e.agent.id, target: e.target?.id, site: e.site?.id, head: e.head };
}

// A local, bounded tactical recording. Sample the simulation rather than the
// screen, so frame drops don't lose events and reviewing never re-runs the AI.
export class MatchLog {
  rounds = [];
  total = stats();

  begin(match) {
    this.current = { frames: [snapshot(match, 0)], events: [], stats: stats(), duration: 0 };
    this.rounds.push(this.current);
  }

  // Called once for each fixed tick that *started* in the live phase, including
  // the one that decided the round. The bomb clock can jump and isn't elapsed time.
  step(match, dt) {
    const round = this.current;
    const t = (round.duration += dt);
    const end = match.phase !== 'live';
    let sample = end || t - round.frames.at(-1).t >= INTERVAL - 1e-8;
    for (const e of match.events) {
      if (landmarks.has(e.type)) {
        round.events.push(clockEvent(t, e));
        sample = true;
      }
      if (e.agent !== match.player) continue;
      const s = round.stats;
      if (e.type === 'shot') s.shots++;
      if (e.target?.team !== 1) continue;
      if (e.type === 'hit') {
        s.hits++;
        s.damage += e.damage;
      }
      if (e.type === 'kill') {
        s.kills++;
        if (e.head) s.headshots++;
      }
    }
    if (sample) round.frames.push(snapshot(match, t));
    if (end) {
      round.winner = match.winner;
      round.reason = match.reason;
      for (const key of Object.keys(this.total)) this.total[key] += round.stats[key];
    }
  }
}

const between = (start, end, f) => ({
  x: start.x + (end.x - start.x) * f,
  z: start.z + (end.z - start.z) * f,
});

export function reviewFrame(round, time) {
  const { frames, duration } = round;
  const t = clamp(time, 0, duration);
  const i = frames.findLastIndex((frame) => frame.t <= t);
  const a = frames[i];
  const b = frames[i + 1];
  if (!b) return a;
  const f = (t - a.t) / (b.t - a.t);
  // Interpolate movement only. Possession, eliminations and the plant are
  // discrete events and must not be visible even one tick early.
  return {
    ...a,
    t,
    hostage: a.hostage && { ...a.hostage, ...between(a.hostage, b.hostage, f) },
    agents: a.agents.map((p, id) => ({
      ...p,
      ...between(p, b.agents[id], f),
      yaw: p.yaw + angle(b.agents[id].yaw - p.yaw) * f,
    })),
  };
}
