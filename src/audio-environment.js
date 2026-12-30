import { fade, sample, tau, voice } from './audio-synth.js';

export const roomAt = (map, p) =>
  map?.ceilings?.find((r) => Math.abs(p.x - r.x) <= r.w / 2 && Math.abs(p.z - r.z) <= r.d / 2);

export function positioned(ctx, output, point, radius = 3) {
  const pan = ctx.createPanner();
  pan.panningModel = 'HRTF';
  pan.refDistance = radius;
  pan.positionX.value = point.x;
  pan.positionY.value = point.y ?? 1.35;
  pan.positionZ.value = point.z;
  pan.connect(output);
  return pan;
}

function soundscape(ctx, id) {
  const { sin, exp } = Math;
  const alpine = id === 'blackridge';
  const dock = id === 'port-ember';
  const loop = { rate: 16000, loop: true };
  // A broad stereo weather layer and a shorter, unsynchronised local source.
  let drop = 0;
  const air = sample(
    ctx,
    7.7,
    (t, low, n, side) => {
      const swell = 0.8 + 0.23 * sin(1.57 * t + side) + 0.12 * sin(3.4 * t);
      if (alpine) {
        drop = n > 0.995 ? 0.09 : drop * 0.987;
        return (low * 0.048 + n * (0.009 + drop)) * swell;
      }
      return (low * (dock ? 0.06 : 0.042) + 0.005 * n * swell) * swell;
    },
    { ...loop, stereo: true },
  );
  const water = sample(
    ctx,
    5.3,
    (t, low, n) => {
      const wash = 0.85 + 0.12 * sin(2.3 * t) + 0.09 * sin(11 * t);
      if (dock) return (0.019 * sin(365 * t) + 0.012 * sin(740 * t) + 0.063 * low) * wash;
      return (0.12 * low + (alpine ? 0.007 : 0.024) * n) * wash;
    },
    loop,
  );

  let call;
  if (dock) {
    call = sample(ctx, 3, (t) => {
      const phase = tau * 98 * t + 1.5 * sin(4 * t);
      return (
        (sin(phase) + 0.4 * sin(1.505 * phase) + 0.21 * sin(2 * phase)) *
        (1 - exp(-3 * t)) *
        exp(-1.6 * Math.max(0, t - 1.2))
      );
    });
  } else if (!alpine) {
    call = sample(ctx, 0.94, (t) => {
      const u = t % 0.29;
      if (u > 0.16) return 0;
      const trill = (1700 + 210 * sin(7 * t)) * u + 2500 * u * u;
      return sin(tau * trill) * sin((Math.PI * u) / 0.16) ** 2;
    });
  }
  return { air, water, call };
}

export class Environment {
  constructor(ctx, output) {
    this.ctx = ctx;
    this.cache = new Map();
    this.filter = ctx.createBiquadFilter();
    this.level = ctx.createGain();
    this.filter.connect(this.level).connect(output);
    this.loops = [];
  }

  set(map) {
    if (map === this.map) return;
    const ctx = this.ctx;
    for (const sound of this.loops) fade(ctx, sound, map ? 0.3 : 0.04);
    if (this.call) fade(ctx, this.call);
    this.loops = [];
    this.call = null;
    this.map = map;
    if (!map) return;
    const { id } = map;
    if (!this.cache.has(id)) this.cache.set(id, soundscape(ctx, id));
    this.bank = this.cache.get(id);
    const dock = id === 'port-ember';
    const fountain = map.blocks?.find((b) => b.kind === 'fountain');
    const point = fountain || (dock ? { x: -18, z: 27 } : { x: 23, z: -6 });
    const local = positioned(ctx, this.filter, point, fountain ? 4 : 16);
    this.loops = [
      voice(ctx, this.filter, this.bank.air, 0, { loop: true }),
      voice(ctx, local, this.bank.water, 0, { loop: true, rate: fountain ? 1.2 : 0.84 }),
    ];
    for (const sound of this.loops) sound.gain.setTargetAtTime(1, ctx.currentTime, 0.32);
    this.nextCall = dock ? 11 : 3;
  }

  update(inside, dt = 0) {
    if (!this.map) return;
    if (this.inside !== inside) {
      this.inside = inside;
      this.filter.frequency.setTargetAtTime(inside ? 920 : 11000, this.ctx.currentTime, 0.12);
      this.level.gain.setTargetAtTime(inside ? 0.39 : 1, this.ctx.currentTime, 0.12);
    }
    if (inside || !this.bank.call || (this.nextCall -= dt) > 0) return;
    const dock = this.map.id === 'port-ember';
    this.nextCall = (dock ? 31 : 9) + Math.random() * 10;
    this.call = voice(this.ctx, this.filter, this.bank.call, dock ? 0.012 : 0.015, {
      rate: dock ? 1 : 0.82 + Math.random() * 0.38,
    });
    this.call.onend = () => (this.call = null);
  }
}
