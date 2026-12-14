import { WEAPONS } from './equipment.js';
import { eyeHeight } from './spatial.js';

// All effects are synthesized locally. Generate the noisy transients once,
// then play them with small timing and pitch variations in world space.
export class Sound {
  constructor(profile) {
    this.profile = profile;
  }

  unlock() {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext());
      this.master = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      this.master.connect(limiter).connect(ctx.destination);
      this.volume();
      this.bank = {};
      const noise = () => 2 * Math.random() - 1;
      const buffer = (name, seconds, wave) => {
        const buf = ctx.createBuffer(1, Math.floor(seconds * ctx.sampleRate), ctx.sampleRate);
        const out = buf.getChannelData(0);
        let low = 0;
        for (let i = 0; i < out.length; i++) {
          const t = i / ctx.sampleRate;
          low = low * 0.91 + noise() * 0.09;
          out[i] = wave(t, low, noise());
        }
        this.bank[name] = buf;
      };
      for (const [i, id] of Object.keys(WEAPONS).entries()) {
        buffer(id, 0.8, (t, low, n) => {
          const snap = (n + low * 2) * Math.exp(-t * (50 - i * 9));
          const bass = Math.sin((410 - i * 71) * t + 6 * Math.log(1 + t * 80)) * Math.exp(-t * 21);
          const tail = low * (Math.exp(-t * [10, 14, 6.8][i]) + 0.65 * Math.exp(-Math.abs(t - 0.12) * 40));
          const slap = (low + 0.18 * n) * Math.exp(-Math.abs(t - 0.055 - i * 0.012) * 55);
          return Math.tanh(snap * 1.7 + bass * [0.91, 0.7, 1.32][i] + tail + slap);
        });
      }
      buffer(
        'step',
        0.33,
        (t, l, n) =>
          (l + 0.05 * n + 0.32 * Math.sin(t * 393)) * Math.exp(-25 * t) +
          (l + n * 0.09) * Math.exp(-Math.abs(t - 0.103) * 31),
      );
      buffer('cloth', 0.34, (t, l, n) => (l + 0.18 * n) * Math.exp(-Math.abs(t - 0.08) * 17));
      buffer('tick', 0.15, (t) => 0.42 * Math.sin(5270 * t) * Math.exp(-30 * t));
      buffer('thud', 1.8, (t, l, n) =>
        Math.tanh(
          (l * 3 + 0.15 * n + 0.45 * Math.sin(252 * t + 12 * Math.log1p(36 * t))) * Math.exp(-3.6 * t),
        ),
      );
      buffer('metal', 0.22, (t, l, n) => (0.5 * n + Math.sin(6400 * t) * 0.23 + l) * Math.exp(-45 * t));
      buffer('click', 0.09, (t, l, n) => (0.08 * n + Math.sin(7050 * t) * 0.2) * Math.exp(-60 * t));
      buffer('wind', 5, (t, l) => l * 0.12 * Math.sin((Math.PI * t) / 5) ** 2);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  volume() {
    if (this.ctx)
      this.master.gain.setTargetAtTime(
        this.profile.muted ? 0 : this.profile.volume / 100,
        this.ctx.currentTime,
        0.02,
      );
  }

  play(name, volume = 1, source, delay = 0, rate = 1) {
    if (!this.ctx || this.profile.muted) return;
    const ctx = this.ctx;
    const sound = ctx.createBufferSource();
    sound.buffer = this.bank[name];
    sound.playbackRate.value = rate * (0.95 + Math.random() * 0.1);
    const gain = ctx.createGain();
    gain.gain.value = volume;
    sound.connect(gain);
    if (source && source !== this.view) {
      const pan = new PannerNode(ctx, {
        panningModel: 'HRTF',
        refDistance: 3,
        positionX: source.x,
        positionY: source.y ?? 1.4,
        positionZ: source.z,
      });
      gain.connect(pan).connect(this.master);
    } else gain.connect(this.master);
    sound.start(ctx.currentTime + delay);
  }

  signal(positive) {
    if (!this.ctx) return;
    for (const [i, hz] of (positive ? [440, 660, 880] : [330, 247, 165]).entries()) {
      const ctx = this.ctx,
        start = ctx.currentTime + i * 0.105;
      const osc = ctx.createOscillator(),
        gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.4);
      osc.connect(gain).connect(this.master);
      osc.start(start);
      osc.stop(start + 0.41);
    }
  }

  listen({ view, agents, bomb, timer }, dt) {
    if (!this.ctx) return;
    this.view = view;
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = view.x;
      l.positionY.value = eyeHeight(view);
      l.positionZ.value = view.z;
      l.forwardX.value = Math.sin(view.yaw);
      l.forwardZ.value = -Math.cos(view.yaw);
    }
    this.wind = (this.wind || 0) - dt;
    if (this.wind <= 0) {
      this.wind = 2.5;
      this.play('wind');
    }
    for (const a of agents) {
      if (a.footstep > (this.steps?.[a.id] ?? 0)) {
        this.play('step', a.sprint ? 0.66 : 0.45, a);
        if (a.sprint) this.play('cloth', 0.22, a, 0.065);
      }
    }
    this.steps = agents.map((a) => a.footstep);
    if (bomb?.site) {
      const beat = Math.ceil(timer / (timer <= 8 ? 0.4 : 1));
      if (beat !== this.beat) this.play('tick', 0.55, bomb.position);
      this.beat = beat;
    } else this.beat = null;
  }

  event(e) {
    if (e.type === 'shot') {
      this.play(e.agent.weapon, 0.78, e.agent);
      if (!e.target) this.play('metal', 0.32, e, 0.04, 1.4);
    }
    if (e.type === 'reload') {
      const duration = WEAPONS[e.agent.weapon].reload;
      this.play('cloth', 0.45, e.agent);
      this.play('metal', 0.5, e.agent, duration * 0.2);
      this.play('cloth', 0.4, e.agent, duration * 0.43);
      this.play('metal', 0.6, e.agent, duration * 0.65, 0.62);
      this.play('metal', 0.55, e.agent, duration * 0.76, 1.2);
    }
    if (e.type === 'hit' && e.agent === this.view) this.play('click', 1.2, undefined, 0, 1.6);
    if (e.type === 'escort') this.signal(true);
    if (e.type === 'pickup') this.play('cloth', 0.7, e.agent);
    if (e.type === 'plant') this.signal(e.agent.team === 0);
    if (e.reason === 'Bomb detonated') this.play('thud');
    if (e.type === 'round') this.signal(e.winner === 0);
  }
}
