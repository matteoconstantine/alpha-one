import { MathUtils } from 'three';

const { clamp, damp, lerp, smoothstep } = MathUtils;
const handling = {
  pistol: { zoom: 53, raise: 18, kick: 0.88 },
  smg: { zoom: 49, raise: 15, kick: 0.71 },
  rifle: { zoom: 44, raise: 12, kick: 1 },
};

// Animation only. Match owns movement, hit tests, timing and spread.
export class ViewMotion {
  constructor() {
    this.reset();
  }

  reset() {
    this.sprint = this.strafe = this.speed = this.stride = this.action = 0;
    this.weapon = null;
    this.raised = this.aim = this.kick = this.velocity = 0;
    this.swayX = this.swayY = this.lookX = this.lookY = 0;
    this.flash = this.recovery = 0;
    this.fov = 71;
  }

  look(dx, dy) {
    this.lookX = clamp(this.lookX + dx * 0.31, -0.085, 0.085);
    this.lookY = clamp(this.lookY + dy * 0.31, -0.085, 0.085);
  }

  fire(weapon) {
    const force = handling[weapon].kick;
    this.kick = Math.min(1, this.kick + 0.54 * force);
    this.velocity = 37 * force;
    this.flash = 1;
    this.recovery = 0.24;
  }

  update(dt, view, speed, strafe) {
    const spec = handling[view.weapon];
    if (this.weapon && this.weapon !== view.weapon) {
      this.action = 1;
      this.raised = this.kick = this.velocity = this.flash = 0;
    }
    this.weapon = view.weapon;
    this.action = damp(this.action, view.acting ? 1 : 0, 14, dt);
    this.speed = damp(this.speed, speed, 13, dt);
    this.strafe = damp(this.strafe, strafe, 11, dt);
    this.stride += dt * 9.1 * Math.sqrt(this.speed / 4.8);
    const raising = view.aim && !view.acting && !view.ready && !view.reload && view.alive;
    this.raised = damp(this.raised, raising ? 1 : 0, spec.raise, dt);
    this.aim = smoothstep(this.raised, 0, 1);
    const run = view.sprint && !raising && !view.acting && !view.reload && !this.recovery ? 1 : 0;
    this.sprint = damp(this.sprint, run, run ? 7.5 : 18, dt);
    this.fov = lerp(71 + 3 * this.sprint, spec.zoom, this.aim);
    this.swayX = damp(this.swayX, this.lookX, 24, dt);
    this.swayY = damp(this.swayY, this.lookY, 24, dt);
    this.lookX *= Math.exp(-13 * dt);
    this.lookY *= Math.exp(-13 * dt);
  }

  // Exact critically damped return. Integrate *after* drawing the impulse
  // so even a shot between two slow frames gets a flash and a kick.
  settle(dt) {
    const omega = 32;
    const decay = Math.exp(-omega * dt);
    const v = (this.velocity + omega * this.kick) * dt;
    this.kick = (this.kick + v) * decay;
    this.velocity = (this.velocity - omega * v) * decay;
    this.flash = Math.max(0, this.flash - dt / 0.061);
    this.recovery = Math.max(0, this.recovery - dt);
  }
}
