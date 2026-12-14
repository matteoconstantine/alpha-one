import * as T from 'three';
import { texture } from './viewmodel-parts.js';
import { buildView, poseView } from './viewmodel.js';
import { buildActor, thighLength, shinLength } from './actor-art.js';

// Every rigid part is one mesh. Clones share the geometry and surface atlas.
const actors = [],
  equipment = [];
const { sin, cos, PI, min, max, hypot, atan2, acos } = Math;
const { lerp, clamp } = T.MathUtils;

const flareMap = texture((ctx, n) => {
  ctx.translate(n / 2, n / 2);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, n / 2);
  glow.addColorStop(0, 'white');
  glow.addColorStop(0.12, '#fff6bd');
  glow.addColorStop(0.28, '#ffb04d96');
  glow.addColorStop(0.5, '#ff96222e');
  glow.addColorStop(0.76, '#ff621109');
  glow.addColorStop(1, '#ff621100');
  ctx.fillStyle = glow;
  ctx.fillRect(-n / 2, -n / 2, n, n);
  for (let i = 0; i < 11; ++i) {
    ctx.rotate(2.4);
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(120 - i * 5, 0);
    ctx.lineTo(0, 19);
    ctx.fill();
  }
}, 256);

function flash(parent, y, z) {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map: flareMap,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  sprite.name = 'flare';
  sprite.visible = false;
  sprite.position.set(0, y, z);
  sprite.material.color.setScalar(4);
  parent.add(sprite);
  return sprite;
}

function pulse(sprite, fire, time, scale) {
  sprite.visible = fire > 0.035;
  if (!sprite.visible) {
    sprite.scale.setScalar(0);
    return;
  }
  sprite.material.opacity = min(1, fire * 1.8);
  sprite.material.rotation = time * 62;
  const size = scale * (0.4 + fire * 0.6);
  sprite.scale.set(size, size, 1);
}

function instance(template) {
  const root = template.clone();
  const joints = {};
  root.traverse((obj) => {
    if (obj.name) joints[obj.name] = obj;
    if (obj.isSprite || obj.name === 'reticle') obj.material = obj.material.clone();
  });
  root.userData.joints = joints;
  return root;
}

export function createActor(team, variant = 0) {
  const look = team === 2 ? 0 : Math.abs(variant | 0) % 5;
  const group = instance((actors[team * 5 + look] ??= buildActor(team, look)));
  const { joints } = group.userData;
  if (team !== 2) {
    joints.flare = flash(joints.arms, 0.015, -0.711);
    joints.flare.position.x = -0.022;
  }
  group.userData.stride = look * 1.27;
  group.userData.stance = 0.076 * sin(look * 2.5);
  // The pack, shoulder bag and work vest have different resting depths.
  group.userData.restHeight = team === 0 ? 0.29 : team === 1 ? 0.198 : 0.16;
  group.userData.restTilt = team === 0 ? 0.71 : team === 1 ? 0.27 : 0.1;
  animateActor(group, {});
  return group;
}

// Solve thigh and shin in each leg's own slightly turned-out plane. Keep the
// sole planted independently of the shin, rolling onto the toe at the back.
function stepLeg(j, s, height, forward, lift, toe, crouch) {
  const down = height - lift - 0.09 * cos(toe) - (toe < 0 ? -0.079 : 0.188) * sin(toe);
  const spread = s * (0.045 + 0.035 * crouch);
  const vertical = hypot(down, spread);
  const reach = hypot(vertical, forward);
  const a = thighLength,
    b = shinLength;
  const angle =
    atan2(forward, vertical) + acos(clamp((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1));
  const bend = acos(clamp((reach * reach - a * a - b * b) / (2 * a * b), -1, 1));
  const out = atan2(spread, down);
  j[`leg${s}`].rotation.set(angle, -s * (0.13 + 0.32 * crouch), out, 'YZX');
  j[`knee${s}`].rotation.x = -bend;
  const ankle = j[`ankle${s}`];
  ankle.rotation.set(bend - angle, 0, -out, 'XZY');
  ankle.rotateX(-toe);
}

export function animateActor(
  group,
  {
    time = 0,
    speed = 0,
    pitch = 0,
    fire = 0,
    reload = 0,
    dead = false,
    crouch = 0,
    sprint = 0,
    action = 0,
  } = {},
) {
  const state = group.userData,
    j = state.joints;
  const dt = max(0, min(0.1, time - (state.time ?? time)));
  state.time = time;
  state.stride += dt * (4.6 + speed * 1.77);
  state.fall = dead ? min(1, (state.fall || 0) + dt * 2.6) : 0;
  const fall = state.fall * state.fall * (3 - 2 * state.fall);
  const walk = min(1, speed / 3.8) * (1 - fall);
  const run = sprint * walk * (1 - crouch);
  const step = sin(state.stride) * walk;
  const shift = cos(state.stride) * walk;
  const load = sin(reload * PI),
    breath = sin(time * 2.5);
  const bob = (0.03 + 0.024 * run - 0.016 * crouch) * step * step;
  const height = lerp(0.915 - 0.534 * crouch - bob, state.restHeight, fall);
  j.hips.position.set(-shift * 0.018, height, 0.18 * crouch * (1 - fall));
  j.hips.rotation.y = 0.105 * step;
  for (const s of [-1, 1]) {
    const swing = max(0, s * shift);
    const forward =
      s * (0.098 * (1 - walk) + (0.245 + 0.068 * run - 0.12 * crouch) * step) +
      (0.127 + s * 0.112 + 0.075 * walk) * crouch;
    const lift = swing * swing * (0.102 + 0.075 * run - 0.057 * crouch) * (1 - 0.45 * s * step);
    const toe =
      (s < 0 ? 0.98 * crouch * (1 - 0.7 * walk) : 0) + swing * (0.35 + 0.18 * run - 0.24 * s * step);
    stepLeg(
      j,
      s,
      height,
      lerp(forward, 0.8 - s * 0.031, fall),
      lift,
      lerp(toe, -1.29, fall),
      crouch * (1 - fall),
    );
  }
  const lean =
    -0.088 - 0.343 * crouch - 0.05 * walk - 0.14 * run - 0.1 * action + 0.16 * pitch + 0.008 * breath;
  const twist = state.stance - 0.19 * step + 0.1 * load;
  j.trunk.rotation.set(
    lerp(lean, 1.58, fall),
    twist * (1 - fall),
    0.035 * shift - 0.045 * action * (1 - fall),
  );
  j.head.rotation.set(
    lerp(-lean + 0.86 * pitch - 0.24 * load - 0.49 * action, state.restTilt, fall),
    lerp(0.09 * step - state.stance, -0.3, fall),
    -0.021 * shift,
  );
  const reach = clamp(pitch + 0.13 * fire - 0.57 * load - 0.54 * run - 0.84 * action, -0.92, 1.15);
  j.arms.position.z = j.flare ? -0.036 * fall : 0;
  j.arms.rotation.set(
    lerp(reach - lean + 0.024 * shift, j.flare ? -1.04 : -0.4, fall),
    lerp(0.08 * step - state.stance - 0.22 * run - 0.19 * action, 0.19, fall),
    lerp(0.28 * load + 0.13 * run + 0.06 * action * sin(6 * time), -0.08, fall),
  );
  if (j.flare) pulse(j.flare, dead ? 0 : fire, time, 0.43);
}

export function createViewModel(index) {
  const model = instance((equipment[index] ??= buildView(index)));
  model.userData.index = index;
  const { joints } = model.userData;
  joints.flare = flash(joints.tip, 0, 0);
  animateViewModel(model, {});
  return model;
}

export function animateViewModel(group, state = {}) {
  poseView(group, state);
  const { index, joints } = group.userData;
  pulse(joints.flare, state.fire ?? 0, state.time ?? 0, index === 0 ? 168 : 216);
}
