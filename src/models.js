import * as T from 'three';
import { batch, joint, texture } from './viewmodel-parts.js';
import { buildView, poseView } from './viewmodel.js';

// Every rigid part is one mesh. Clones share the geometry and surface atlas.
const actors = [],
  equipment = [];
const ink = 0x141c25,
  rubber = [0x252e36, 'polymer'],
  steel = [0x667889, 'metal'];
const webbing = [0x30373b, 'weave'],
  cyan = 0x29edff;
const { sin, cos, PI, min, max } = Math;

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

function buildActor(team) {
  const civilian = team === 2,
    blue = team === 0;
  const cloth = civilian ? 0x4c6173 : blue ? 0x476279 : 0x807456;
  const armor = civilian ? 0xff7928 : blue ? 0x30475e : 0x35312d;
  const trim = civilian ? 0xf7f4af : blue ? cyan : 0xff5335;
  const root = new T.Group();
  const hips = joint(root, 'hips', 0, 0.9, 0);
  const trunk = joint(hips, 'trunk');
  const chest = batch(trunk);
  chest.block(cloth, 0, 0.296, 0, 0.442, 0.56, 0.279, 0.093, [], true);
  chest.block(armor, 0, 0.342, 0, 0.457, 0.376, 0.333, 0.063, [], true);
  chest.block(rubber, 0, 0.032, 0, 0.427, 0.103, 0.305, 0.034);
  chest.block(steel, 0, 0.03, -0.158, 0.096, 0.072, 0.025, 0.008);
  chest.block(ink, 0, 0.03, -0.173, 0.061, 0.035, 0.007);
  chest.drum(cloth, 0, 0.554, 0, 0.142, 0.169, 0.096, [], true);
  chest.drum(webbing, 0, 0.553, 0, 0.152, 0.175, 0.032);
  for (const s of [-1, 1]) {
    chest.block(
      civilian ? trim : rubber,
      s * 0.149,
      0.39,
      0,
      0.073,
      0.39,
      0.352,
      0.027,
      [0, 0, -s * 0.09],
      true,
    );
    chest.block(ink, s * 0.225, 0.026, 0, 0.084, 0.14, 0.133, 0.024);
    chest.block(webbing, s * 0.113, 0.032, 0, 0.046, 0.11, 0.314);
    chest.block(steel, s * 0.264, 0.043, 0, 0.012, 0.025, 0.084);
    if (!civilian) {
      chest.block(armor, s * 0.123, 0.233, -0.186, 0.118, 0.167, 0.076, 0.015, [], true);
      chest.block(cloth, s * 0.123, 0.275, -0.226, 0.112, 0.061, 0.023, 0.009);
      chest.block(ink, s * 0.123, 0.231, -0.237, 0.038, 0.061, 0.01);
      chest.block(steel, s * 0.123, 0.242, -0.245, 0.03, 0.014, 0.008);
      chest.block(ink, s * 0.149, 0.463, -0.175, 0.072, 0.067, 0.018);
      chest.block(trim, s * 0.149, 0.47, -0.187, 0.06, 0.022, 0.012);
      chest.mark('seam', cloth, s * 0.149, 0.369, -0.18, 0.063, 0.035, PI);
      chest.block(webbing, s * 0.103, 0.278, 0.281, 0.032, 0.224, 0.012);
      chest.block(steel, s * 0.103, 0.321, 0.288, 0.041, 0.042, 0.01);
      chest.block(ink, s * 0.103, 0.321, 0.294, 0.024, 0.023, 0.005);
    }
  }
  if (civilian) {
    for (const h of [0.218, 0.31]) chest.block(trim, 0, h, 0, 0.461, 0.053, 0.367, 0.02);
    chest.block(ink, 0, 0.248, -0.188, 0.016, 0.157, 0.012);
  } else {
    chest.block(ink, 0, 0.313, 0.179, 0.328, 0.39, 0.153, 0.043, [], true);
    chest.block(armor, 0, 0.28, 0.237, 0.301, 0.23, 0.069, 0.024, [], true);
    for (let i = 0; i < 3; ++i) chest.block(rubber, 0, 0.211 + i * 0.052, 0.272, 0.258, 0.022, 0.009);
    chest.mark('mesh', cloth, 0, 0.35, 0.274, 0.15, 0.044);
    chest.block(trim, 0, 0.403, 0.258, 0.237, 0.016, 0.02);
    chest.block(armor, 0, 0.222, -0.188, 0.111, 0.17, 0.064, 0.017);
    chest.mark('hatch', steel, 0, 0.228, -0.222, 0.086, 0.028, PI);
  }
  const badge = civilian ? 'CIVIL' : blue ? 'RESCUE' : '///';
  chest.mark(badge, trim, 0, 0.427, -0.17, 0.206, 0.069, PI);
  chest.mark(badge, trim, 0, 0.449, civilian ? 0.169 : 0.259, 0.221, 0.073);
  chest.finish();

  const head = joint(trunk, 'head', 0, 0.561, -0.033);
  const face = batch(head);
  face.oval(civilian ? 0xbc845d : ink, 0, 0.144, 0, 0.26, 0.324, 0.287, [], !civilian);
  if (!civilian) {
    face.block(armor, 0, 0.085, -0.096, 0.182, 0.124, 0.132, 0.04);
    for (let i = 0; i < 3; i++) face.block(ink, 0, 0.053 + i * 0.025, -0.162, 0.082, 0.012, 0.008);
    face.block(ink, 0, 0.171, -0.103, 0.257, 0.11, 0.128, 0.039);
    face.plate(
      [blue ? 0x135176 : 0x8d3920, 'glass'],
      -0.157,
      0.034,
      [
        [-0.112, 0.195],
        [-0.083, 0.207],
        [0.083, 0.207],
        [0.112, 0.195],
        [0.098, 0.143],
        [0.049, 0.135],
        [0, 0.146],
        [-0.049, 0.135],
        [-0.098, 0.143],
      ],
      0.004,
    );
    for (const s of [-1, 1]) {
      face.block(trim, s * 0.052, 0.184, -0.179, 0.081, 0.011, 0.005, 0, [0, 0, s * 0.1]);
      face.block(webbing, s * 0.078, 0.094, -0.128, 0.039, 0.072, 0.065, 0, [0, s * 0.32, -s * 0.24]);
      face.block(steel, s * 0.086, 0.096, -0.157, 0.019, 0.035, 0.01, 0, [0, s * 0.32, -s * 0.24]);
    }
    face.oval(blue ? armor : cloth, 0, 0.228, 0.001, 0.312, 0.226, 0.344, [], true);
    face.drum(rubber, 0, 0.227, 0, 0.148, 0.162, 0.045);
    face.block(ink, 0, 0.231, 0.153, 0.165, 0.055, 0.037);
    face.mark('chevron', trim, 0, 0.232, 0.173, 0.12, 0.035);
    if (blue) {
      face.block(armor, 0, 0.227, -0.106, 0.308, 0.04, 0.186, 0.015);
      face.block(ink, 0, 0.264, -0.16, 0.067, 0.081, 0.038, 0.01);
      face.block(trim, 0, 0.26, -0.181, 0.042, 0.018, 0.01);
    } else {
      face.drum(0x5b5544, 0, 0.032, 0, 0.17, 0.19, 0.098, [0.14], true);
      face.block(ink, 0, 0.233, 0, 0.302, 0.045, 0.34, 0.021);
    }
  } else {
    face.oval(0x372d29, 0, 0.198, 0.033, 0.271, 0.245, 0.277);
    face.oval(0xffa124, 0, 0.245, 0, 0.302, 0.188, 0.33);
    face.block(armor, 0, 0.23, -0.028, 0.331, 0.032, 0.404, 0.015);
    face.block([0x35353a, 'glass'], 0, 0.165, -0.122, 0.231, 0.066, 0.072, 0.022);
    face.block(0xd8d8af, 0, 0.183, -0.158, 0.184, 0.005, 0.004);
    face.oval(0xc18d69, 0, 0.12, -0.136, 0.041, 0.068, 0.058);
    face.block(0x77443a, 0, 0.079, -0.13, 0.061, 0.009, 0.009);
  }
  for (const s of [-1, 1]) {
    face.block(rubber, s * 0.144, 0.154, 0, 0.053, 0.132, 0.09, 0.022);
    face.drum(steel, s * 0.168, 0.154, 0, 0.042, 0.042, 0.011, [0, 0, PI / 2]);
    face.drum(ink, s * 0.175, 0.154, 0, 0.033, 0.033, 0.008, [0, 0, PI / 2]);
    face.block(trim, s * 0.18, 0.16, 0, 0.006, 0.014, 0.052);
    face.panel(
      civilian ? armor : rubber,
      s * 0.052,
      0.02,
      [
        [-0.126, 0.253],
        [-0.082, 0.312],
        [0.011, 0.338],
        [0.094, 0.302],
        [0.128, 0.248],
        [0.021, 0.295],
      ],
      0.003,
    );
  }
  face.finish();

  const arms = joint(trunk, 'arms', 0, 0.465, 0);
  const hands = batch(arms);
  for (const s of [-1, 1]) {
    const leg = joint(hips, `leg${s}`, s * 0.119, -0.008, 0);
    const thigh = batch(leg);
    thigh.drum(cloth, 0, -0.18, 0, 0.118, 0.09, 0.436, [], true);
    thigh.block(armor, s * 0.093, -0.178, 0, 0.075, 0.183, 0.165, 0.021, [], true);
    thigh.drum(rubber, 0, -0.25, 0, 0.11, 0.108, 0.039);
    thigh.block(webbing, s * 0.132, -0.145, 0, 0.012, 0.058, 0.144);
    thigh.block(steel, s * 0.14, -0.164, 0, 0.009, 0.039, 0.035);
    thigh.mark('seam', cloth, s * 0.132, -0.214, 0, 0.12, 0.035, (s * PI) / 2);
    thigh.finish();
    const knee = joint(leg, `knee${s}`, 0, -0.413, 0);
    const calf = batch(knee);
    calf.drum(cloth, 0, -0.154, 0, 0.095, 0.076, 0.343, [], true);
    calf.block(armor, 0, -0.016, -0.064, 0.16, 0.181, 0.114, 0.04);
    calf.block(rubber, 0, -0.018, -0.121, 0.095, 0.056, 0.014, 0.006);
    calf.mark('mesh', 0xffffff, 0, -0.018, -0.129, 0.081, 0.044, PI);
    calf.drum(webbing, 0, -0.053, 0, 0.098, 0.095, 0.037);
    calf.drum(rubber, 0, -0.332, 0, 0.089, 0.096, 0.162);
    calf.drum(webbing, 0, -0.272, 0, 0.093, 0.094, 0.033);
    for (let i = 0; i < 3; ++i) calf.block(steel, 0, -0.309 - i * 0.022, -0.088, 0.088, 0.01, 0.017);
    calf.block(ink, 0, -0.411, -0.049, 0.185, 0.12, 0.286, 0.043);
    calf.block(rubber, 0, -0.456, -0.049, 0.189, 0.046, 0.29, 0.012);
    calf.finish();

    const reach = s < 0 ? 0.414 : 0.263;
    hands.oval(cloth, s * 0.259, -0.081, -0.077, 0.184, 0.316, 0.217, [0.74], true);
    hands.block(armor, s * 0.294, -0.033, -0.056, 0.124, 0.174, 0.203, 0.035, [0.48]);
    hands.block(ink, s * 0.354, -0.035, -0.057, 0.012, 0.098, 0.151, 0, [0.48]);
    hands.block(trim, s * 0.36, -0.02, -0.049, 0.009, 0.034, 0.138, 0, [0.48]);
    hands.mark('chevron', cloth, s * 0.361, -0.058, -0.068, 0.11, 0.034, [0.48, (s * PI) / 2]);
    hands.oval(rubber, s * 0.251, -0.181, -0.16, 0.161, 0.157, 0.173);
    if (civilian) {
      hands.oval(cloth, s * 0.156, -0.238, -0.171, 0.348, 0.151, 0.153, [0, 0, s * 0.39], true);
      hands.oval(0xb68161, s * 0.048, -0.295, -0.179, 0.131, 0.124, 0.157);
    } else {
      hands.oval(
        cloth,
        s * 0.151,
        -0.142,
        -(reach + 0.143) / 2,
        0.151,
        0.154,
        s < 0 ? 0.43 : 0.331,
        [0.23, s * 0.99, 0],
        true,
      );
      hands.block(ink, s * 0.033, -0.093, -reach, 0.137, 0.132, 0.143, 0.043);
      for (let i = 0; i < 3; i++)
        hands.block(rubber, s * 0.099, -0.082, -reach + 0.031 - i * 0.031, 0.014, 0.065, 0.021);
    }
  }
  if (!civilian) {
    hands.block(ink, 0, -0.011, -0.326, 0.115, 0.126, 0.552, 0.017);
    hands.block(steel, 0, 0.017, -0.486, 0.121, 0.072, 0.228, 0.013);
    hands.block(trim, 0, 0.021, -0.472, 0.125, 0.014, 0.125);
    hands.block(rubber, 0, 0.078, -0.291, 0.079, 0.091, 0.144, 0.014);
    hands.block([0x36768c, 'glass'], 0, 0.083, -0.363, 0.055, 0.046, 0.008);
    for (let i = 0; i < 5; i++) hands.block(rubber, 0, 0.051, -0.418 - i * 0.033, 0.09, 0.019, 0.021);
    hands.drum(ink, 0, 0, -0.641, 0.043, 0.043, 0.102, [PI / 2]);
    hands.drum(steel, 0, 0, -0.648, 0.046, 0.046, 0.035, [PI / 2]);
    hands.drum(trim, 0, 0, -0.669, 0.045, 0.045, 0.007, [PI / 2]);
    hands.drum(rubber, 0, 0, -0.694, 0.029, 0.029, 0.008, [PI / 2]);
    flash(arms, 0, -0.741);
  }
  hands.finish();
  return root;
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

export function createActor(team) {
  const group = instance((actors[team] ??= buildActor(team)));
  animateActor(group, {});
  return group;
}

export function animateActor(group, { time = 0, speed = 0, pitch = 0, fire = 0, reload = 0, dead = false }) {
  const state = group.userData,
    j = state.joints;
  const dt = max(0, min(0.1, time - (state.time ?? time)));
  state.time = time;
  state.stride = (state.stride ?? 0) + dt * (6 + speed * 1.75);
  state.fall = dead ? min(1, (state.fall || 0) + dt * 2.6) : 0;
  const fall = state.fall,
    walk = min(1, speed / 3.8) * (1 - fall);
  const step = sin(state.stride) * walk,
    load = sin(reload * PI);
  j.hips.position.y = 0.9 + 0.047 * Math.abs(step) - 0.697 * fall;
  j.hips.rotation.set(fall * 1.56, 0, step * 0.052 + fall * 0.18);
  for (const s of [-1, 1]) {
    j[`leg${s}`].rotation.x = 0.13 + s * step * 0.69 + 0.21 * walk + fall * s * 0.034;
    j[`leg${s}`].rotation.z = s * 0.055;
    j[`knee${s}`].rotation.x = -0.246 - max(0, s * cos(state.stride)) * walk + fall * 0.044;
  }
  j.trunk.rotation.x = -0.075 - 0.12 * walk + 0.25 * pitch + sin(time * 2.7) * 0.01;
  j.head.rotation.x = 0.075 + 0.6 * pitch - 0.23 * load;
  j.arms.rotation.set(0.075 + 0.75 * pitch + 0.16 * fire - 0.62 * load - fall, -0.04 * step, 0.46 * load);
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
