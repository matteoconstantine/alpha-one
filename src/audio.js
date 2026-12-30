import { WEAPONS } from './equipment.js';
import { eyeHeight } from './spatial.js';
import { effects, reflections } from './audio-effects.js';
import { Environment, roomAt } from './audio-environment.js';
import { Score } from './audio-score.js';
import { voice } from './audio-synth.js';

export class Sound {
  constructor(profile) {
    this.profile = profile;
    this.sceneName = 'lobby';
  }

  unlock() {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext());
      this.master = ctx.createGain();
      this.music = ctx.createGain();
      this.fx = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      this.music.connect(this.master);
      this.fx.connect(this.master);
      this.master.connect(limiter).connect(ctx.destination);
      this.bank = effects(ctx);
      this.score = new Score(ctx, this.music);
      this.air = new Environment(ctx, this.fx);
      this.sends = {
        open: reflections(ctx, this.fx, false),
        room: reflections(ctx, this.fx, true),
      };
      this.volume();
      this.scene(this.sceneName, this.match);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  volume() {
    if (!this.ctx) return;
    const mute = this.profile.muted ? 0 : 1;
    this.master.gain.setTargetAtTime(mute * ((this.profile.volume ?? 65) / 100), this.ctx.currentTime, 0.02);
    this.music.gain.setTargetAtTime((this.profile.music ?? 40) / 100, this.ctx.currentTime, 0.04);
    this.fx.gain.setTargetAtTime((this.profile.effects ?? 85) / 100, this.ctx.currentTime, 0.04);
  }

  scene(name, match) {
    this.sceneName = name;
    this.match = match;
    if (!this.ctx) return;
    this.score.set(name === 'paused' ? 'lobby' : name);
    const live = name === 'buy' || name === 'live' || name === 'result' || name === 'paused';
    this.air.set(live ? match?.map : null);
    if (name === 'live') this.score.cue('start');
    if (name === 'result' || name === 'over') this.score.cue(match?.winner === 0 ? 'win' : 'loss');
    if (name === 'paused')
      this.music.gain.setTargetAtTime(((this.profile.music ?? 40) / 100) * 0.35, this.ctx.currentTime, 0.05);
    else this.volume();
  }

  play(name, volume = 1, source, delay = 0, rate = 1) {
    if (!this.ctx || this.profile.muted || !this.bank[name]) return;
    const ctx = this.ctx;
    const output = source && source !== this.view ? this.space(source) : this.fx;
    voice(ctx, output, this.bank[name], volume, {
      when: ctx.currentTime + delay,
      rate: rate * (0.95 + Math.random() * 0.1),
    });
  }

  space(source) {
    const pan = new PannerNode(this.ctx, {
      panningModel: 'HRTF',
      refDistance: 3,
      positionX: source.x,
      positionY: source.y ?? 1.4,
      positionZ: source.z,
    });
    const inside = !!roomAt(this.match?.map, this.view ?? source);
    pan.connect(inside ? this.sends.room : this.sends.open);
    return pan;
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
      osc.connect(gain).connect(this.fx);
      osc.start(start);
      osc.stop(start + 0.41);
    }
  }

  listen(match, dt) {
    if (!this.ctx) return;
    this.view = match.view;
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = match.view.x;
      l.positionY.value = eyeHeight(match.view);
      l.positionZ.value = match.view.z;
      l.forwardX.value = Math.sin(match.view.yaw);
      l.forwardZ.value = -Math.cos(match.view.yaw);
    }
    const inside = !!roomAt(match.map, match.view);
    this.air.update(inside, dt);
    for (const a of match.agents) {
      if (a.footstep > (this.steps?.[a.id] ?? 0)) {
        this.play(inside ? 'tile' : 'step', a.sprint ? 0.66 : 0.45, a);
        if (a.sprint) this.play('cloth', 0.22, a, 0.065);
      }
    }
    this.steps = match.agents.map((a) => a.footstep);
    if (match.bomb?.site) {
      const beat = Math.ceil(match.timer / (match.timer <= 8 ? 0.4 : 1));
      if (beat !== this.beat) this.play('tick', 0.55, match.bomb.position);
      this.beat = beat;
    } else this.beat = null;
  }

  event(e) {
    if (e.type === 'shot') {
      this.play(e.agent.weapon, 0.78, e.agent);
      if (!e.target && e.surface) this.play(e.surface, 0.34, e, 0.04, e.surface === 'metal' ? 1.3 : 1);
    }
    if (e.type === 'reload') this.play('reload', 0.55, e.agent, 0, 1.8 / WEAPONS[e.agent.weapon].reload);
    if (e.type === 'hit' && e.agent === this.view) this.play(e.target.team === 1 ? 'hit' : 'click', 1.1);
    if (e.type === 'escort') this.signal(true);
    if (e.type === 'pickup') this.play('cloth', 0.7, e.agent);
    if (e.type === 'plant') this.signal(e.agent.team === 0);
    if (e.reason === 'Bomb detonated') this.play('thud');
    if (e.type === 'round') this.signal(e.winner === 0);
    if (e.type === 'order' && e.accepted) this.play('order', 0.7);
    if (e.type === 'contact') this.play('contact', 0.62, e.position);
  }
}
