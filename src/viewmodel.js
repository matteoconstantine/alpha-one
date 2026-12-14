import * as T from 'three';
import { batch, contour, joint, texture } from './viewmodel-parts.js';
import { aperture, designs, shell } from './viewmodel-shells.js';

const { sin, cos, PI } = Math;
const { clamp, damp, smoothstep } = T.MathUtils;
const hide = [0x252c30, 'leather'],
  black = [0x10171b, 'polymer'];
const flex = [0x363c40, 'grip'],
  pad = [0x394248, 'polymer'];
const navy = [0x364554, 'cloth'],
  webbing = [0x252d34, 'weave'];
const steel = [0x86949c, 'metal'],
  stitch = 0xa9ac9a;

function sleeve(b, left) {
  const s = left ? -1 : 1;
  const start = new T.Vector3(s * 14, -14, 20);
  const axis = new T.Vector3(s * 0.61, -0.44, 0.76).normalize();
  const up = new T.Vector3(0, 1, 0).projectOnPlane(axis).normalize();
  const frame = new T.Matrix4().makeBasis(new T.Vector3().crossVectors(axis, up), axis, up);
  const rot = new T.Euler().setFromRotationMatrix(frame).toArray().slice(0, 3);
  const point = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(frame).add(start).toArray();
  const cuff = (c, profile) => {
    const path = profile.map(([r, y]) => new T.Vector2(r, y));
    b.add(new T.LatheGeometry(path, 18), c, ...start.toArray(), rot);
  };
  // Scalloped folds, double piping, webbing and a molded closure.
  cuff(navy, [
    [46, 88],
    [59, 95],
    [65, 109],
    [62, 117],
    [68, 124],
    [64, 133],
    [71, 143],
    [68, 155],
    [72, 176],
    [69, 189],
    [77, 206],
    [75, 216],
    [83, 242],
    [81, 258],
    [87, 279],
    [85, 301],
    [88, 326],
    [92, 358],
    [95, 392],
    [97, 475],
  ]);
  cuff(hide, [
    [33, 0],
    [43, 13],
    [48, 36],
    [47, 43],
    [52, 52],
    [54, 84],
    [57, 96],
    [49, 109],
  ]);
  cuff(webbing, [
    [49, 48],
    [53, 50],
    [58, 88],
    [59, 91],
    [55, 96],
  ]);
  for (const t of [55, 85]) b.drum(pad, ...point(0, t, 0), 49 + t * 0.13, 49 + t * 0.13, 4, rot);
  b.drum(black, ...point(0, 102, 0), 65, 61, 7, rot);
  b.drum(0xaf8252, ...point(0, 98, 0), 62, 61, 2, rot);
  b.block(black, ...point(0, 73, 55), 54, 39, 10, 3, rot);
  b.block(pad, ...point(0, 73, 60), 48, 32, 5, 2, rot);
  const badge = new T.Euler().setFromRotationMatrix(
    frame.clone().multiply(new T.Matrix4().makeRotationZ(PI)),
  );
  b.mark('A1', 0xe7e1c8, ...point(1, 73, 63), 35, 23, badge.toArray().slice(0, 3));
  for (const x of [-20, 20]) {
    b.block(steel, ...point(x, 73, 63), 2, 19, 2, 0, rot);
    b.block(black, ...point(x, 136, 67), 9, 37, 8, 1, rot);
  }
  b.block(webbing, ...point(0, 137, 69), 38, 28, 5, 2, rot);
  b.mark('seam', stitch, ...point(0, 137, 72), 34, 23, rot);
  b.block(0xb98e59, ...point(0, 137, 73), 32, 6, 4, 0, rot);
}

function curve(b, color, radius, points) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  b.add(new T.TubeGeometry(path, 10, radius, 8), color, 0, 0, 0);
}

function thumb(parent) {
  const b = batch(joint(parent, 'thumb', -19, 17, 25), true);
  b.oval(hide, -3, 5, -7, 41, 46, 65, [0.46]);
  curve(b, hide, 15, [
    [0, 6, -7],
    [-4, 17, -29],
    [1, 26, -52],
    [5, 27, -73],
  ]);
  b.oval(flex, 5, 27, -73, 30, 29, 31);
  b.drum(black, -1, 23, -46, 16, 16, 4, [PI / 2 - 0.29]);
  b.block(pad, -14, 15, -27, 14, 24, 34, 6, [0.42, -0.05, 0.07]);
  for (let i = 0; i < 4; i++) b.block(black, -21, 10 + i * 2, -17 - i * 5, 2, 15, 2, 0, [0.42]);
  b.oval(webbing, -7, 30, -64, 13, 23, 30, [0.12, -0.2, -0.32]);
  b.finish();
}

function glove(left) {
  const parent = new T.Group();
  parent.name = left ? 'left' : 'right';
  const b = batch(parent, true);
  sleeve(b, left);
  if (left) {
    b.oval(hide, -14, 0, 4, 64, 87, 107, [0.15, -0.15, 0.27]);
    b.panel(
      webbing,
      -38,
      14,
      [
        [-37, -23],
        [-42, 5],
        [-29, 19],
        [29, 19],
        [45, 8],
        [35, -22],
      ],
      3,
    );
    b.panel(
      pad,
      -46,
      5,
      [
        [-32, -9],
        [-27, 10],
        [22, 12],
        [36, 1],
        [28, -10],
      ],
      1,
    );
    b.mark('seam', stitch, -50, 0, 1, 55, 19, -PI / 2);
    for (let i = 0; i < 4; i++) {
      const z = -32 + i * 21,
        r = 11.3 - i * 0.48;
      curve(b, hide, r, [
        [-19, 1, z],
        [-36, -18, z],
        [-23, -37, z],
        [10, -44, z],
        [42, -43, z],
        [63, -28, z],
        [67, -18, z],
      ]);
      b.oval(flex, 67, -18, z, r * 2, r * 2, r * 2);
      b.block(black, -40, -20, z, 20, 27, 19, 6, [0, 0, 0.25]);
      b.block(pad, -49, -21, z, 7, 20, 14, 3, [0, 0, 0.25]);
      for (let j = -1; j <= 1; j++) b.block(black, -52 - j, -22 + 4 * j, z, 2, 1, 10);
    }
    thumb(parent);
  } else {
    b.oval(hide, 16, 1, 5, 84, 111, 95, [0.18, 0.17]);
    b.block(webbing, 43, 0, 0, 31, 82, 71, 14, [0.17, 0.12]);
    curve(b, hide, 18, [
      [11, 4, 23],
      [-14, 14, 38],
      [-42, 23, 35],
      [-59, 32, 16],
      [-65, 34, -5],
    ]);
    b.oval(flex, -65, 34, -5, 33, 32, 35);
    b.block(pad, -37, 22, 47, 40, 24, 12, 5, [0.13, -0.22, -0.26]);
    for (let i = 0; i < 4; i++) {
      b.block(black, -50 + i * 7, 26 - i * 2, 50 + i * 1.5, 2, 15, 3, 0, [0.13, -0.22, -0.26]);
    }
    for (let i = 0; i < 4; i++) {
      const y = 30 - i * 21;
      curve(b, hide, 11 - i * 0.4, [
        [21, y, 0],
        [16, y, -35],
        [-10, y, -64],
        [-52, y, -61],
        [-62, y, -48],
        [-62, y, -24],
      ]);
      b.oval(flex, -62, y, -23, 21, 20, 26);
      b.block(pad, -69, y, -39, 8, 16, 23, 3);
      b.block(pad, 28, y, -28, 17, 17, 27, 6, [0, -0.27]);
    }
  }
  b.finish();
  return parent;
}

function glassFilm(index, kit) {
  const [w, h] = kit.window;
  return texture((ctx, n) => {
    const tint = ctx.createRadialGradient(n * 0.48, n * 0.52, n * 0.05, n * 0.5, n * 0.5, n * 0.68);
    tint.addColorStop(0, '#061b290d');
    tint.addColorStop(0.49, '#1a3c531c');
    tint.addColorStop(0.81, '#08668768');
    tint.addColorStop(1, '#39f6ffbf');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, n, n);
    const coat = ctx.createLinearGradient(0, 0, n * 0.65, n);
    coat.addColorStop(0, '#6862ff88');
    coat.addColorStop(0.29, '#66d7ff29');
    coat.addColorStop(0.3, '#91eefa08');
    coat.addColorStop(0.7, '#00457d00');
    coat.addColorStop(1, '#ff884068');
    ctx.fillStyle = coat;
    ctx.fillRect(0, 0, n, n);
    ctx.translate(n / 2, n / 2);
    ctx.scale(n / w, -n / h);
    ctx.strokeStyle = '#9ef6ff93';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (const [x, y] of aperture(index, -1.4)) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#85ecffa1';
    for (let i = -3; i <= 3; i++) {
      for (const s of [-1, 1]) ctx.fillRect(s * (w / 2 - 6) - 1, i * 3, i === 0 ? 3 : 1.1, 0.55);
    }
  }, 512);
}

function projection(index, kit) {
  return texture((ctx, n) => {
    ctx.translate(n / 2, n / 2);
    ctx.scale(n / 32, n / 32);
    const hue = `#${kit.lamp.toString(16).padStart(6, '0')}`;
    ctx.beginPath();
    if (index === 0) {
      for (const a of [0, PI]) {
        ctx.moveTo(cos(a - 0.99) * 6, sin(a - 0.99) * 6);
        ctx.arc(0, 0, 6, a - 0.99, a + 0.99);
      }
    } else if (index === 1) {
      ctx.moveTo(-5, 8);
      ctx.lineTo(0, 4);
      ctx.lineTo(5, 8);
    } else {
      ctx.arc(0, 0, 7.4, 0, 2 * PI);
    }
    for (let i = 0; i < 4; i++) {
      if (index !== 1 || i % 2 === 0) {
        ctx.moveTo(index === 1 ? 5 : 9, 0);
        ctx.lineTo(13, 0);
      }
      ctx.rotate(PI / 2);
    }
    ctx.strokeStyle = '#041322cc';
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.strokeStyle = hue;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 0.92, 0, 2 * PI);
    ctx.strokeStyle = '#040d17dd';
    ctx.stroke();
    ctx.fillStyle = hue;
    ctx.shadowColor = hue;
    ctx.shadowBlur = 8;
    ctx.fill();
  }, 256);
}

function hologram(parent, kit, index) {
  const [w, h] = kit.window;
  const lens = new T.ShapeGeometry(contour(aperture(index, 0.3)));
  const { position, uv } = lens.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, 0.5 + position.getX(i) / w, 0.5 + position.getY(i) / h);
  }
  const layer = (name, geometry, map, intensity, order) => {
    const mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        map,
        color: new T.Color().setScalar(intensity),
      }),
    );
    mesh.name = name;
    mesh.renderOrder = order;
    parent.add(mesh);
  };
  layer('lens', lens, glassFilm(index, kit), 1.55, 1);
  layer('reticle', new T.PlaneGeometry(32, 32), projection(index, kit), 5, 2);
}

// All three rigs share the gloves' geometry and textures, not their joints.
let leftGlove, rightGlove;
export function buildView(index) {
  const root = new T.Group();
  const art = joint(root, 'art');
  art.scale.setScalar(0.001);
  const frame = shell(art, index);
  const kit = designs[index];
  const left = (leftGlove ??= glove(true)).clone();
  const right = (rightGlove ??= glove(false)).clone();
  left.position.set(...kit.palm);
  right.position.set(22, -89, 18);
  frame.add(left, right);
  hologram(art, kit, index);
  return root;
}

// The moving rig pivots about the actual center of the projection. Once
// focused, even a spring impulse or a step cannot pull it off camera -Z.
export function poseView(
  group,
  {
    time = 0,
    speed = 0,
    fire = 0,
    reload = 0,
    aim = 0,
    swayX = 0,
    swayY = 0,
    stride = time * 9.8,
    sprint = 0,
    strafe = 0,
    kick = fire,
  },
) {
  const state = group.userData;
  const { joints: j, index } = state;
  const { palm, core } = designs[index];
  const dt = time - state.time;
  state.time = time;
  const follow = (prev, value, rate) => (dt > 0 && dt < 0.2 ? damp(prev, value, rate, dt) : value);
  const x = (state.x = follow(state.x, clamp(swayX, -0.08, 0.08), 23));
  const y = (state.y = follow(state.y, clamp(swayY, -0.08, 0.08), 21));
  const lean = (state.lean = follow(state.lean, clamp(strafe, -1, 1), 11));
  const walk = (state.walk = follow(state.walk, clamp(speed / 4, 0, 1), 15));
  const loose = 1 - aim;
  const raise = smoothstep(reload, 0, 0.25) - smoothstep(reload, 0.73, 1);
  const grasp = smoothstep(reload, 0.06, 0.26) - smoothstep(reload, 0.72, 0.93);
  const float = smoothstep(reload, 0.23, 0.43) - smoothstep(reload, 0.49, 0.7);
  const settle = smoothstep(reload, 0.62, 0.71) - smoothstep(reload, 0.71, 0.8);
  const run = sprint * (1 - raise);
  const step = sin(stride - 0.3) * walk;
  const land = cos(stride * 2 + 0.3) * walk;
  const breath = sin(time * 1.86);
  const impact = clamp(kick, 0, 1) * (index === 0 ? 1.12 : index === 1 ? 0.68 : 1);
  const jolt = fire * 0.45 + impact * 0.55;
  group.position.set(
    loose *
      ((index === 0 ? 0.158 : 0.17) +
        0.003 * breath +
        (0.01 + 0.016 * run) * step +
        0.052 * run -
        lean * 0.014 -
        x * 0.24 +
        raise * 0.008 -
        float * 0.017),
    loose *
      ((index === 0 ? -0.049 : -0.055) +
        0.003 * cos(time * 2.19) +
        (0.007 + 0.012 * run) * land -
        0.071 * run +
        y * 0.24 +
        impact * 0.019 -
        raise * 0.013 +
        settle * 0.015),
    (index === 0 ? -0.39 : -0.38) +
      aim * (index === 2 ? 0.061 : 0.088) +
      impact * (0.034 - 0.017 * aim) -
      0.038 * run -
      0.033 * raise +
      0.005 * step,
  );
  group.rotation.set(
    loose * (0.078 + 0.012 * land + y * 0.8 - 0.25 * run + 0.14 * raise - 0.054 * float) +
      impact * (0.024 + 0.11 * loose) +
      0.005 * land,
    loose * (0.245 + 0.018 * step + 0.71 * run + x * 0.85 + 0.36 * raise + 0.08 * float) +
      impact * 0.015 * sin(time * 13),
    loose * (-0.056 - lean * 0.08 + 0.25 * run - 0.68 * raise + 0.17 * float - x * 0.47) +
      (0.009 + 0.022 * loose + 0.04 * run) * step -
      0.041 * impact,
    'YXZ',
  );

  j.reticle.material.opacity = 0.26 + 0.74 * smoothstep(aim, 0.1, 0.86);
  j.drive.position.z = index === 1 ? 0 : (index === 0 ? 26 : 17) * jolt + 13 * grasp - 4 * settle;
  j.drive.rotation.x = index === 1 ? 2 * PI * smoothstep(reload, 0.09, 0.89) + 0.82 * jolt : 0;
  j.core.position.set(core[0] - 55 * float, core[1] - 135 * float + 5 * settle, core[2] + 45 * float);
  j.core.rotation.set(0.4 * float, -0.18 * float, -0.32 * float);
  j.left.position.set(
    palm[0] - 29 * grasp - 55 * float,
    palm[1] - 18 * grasp - 135 * float + 6 * settle - jolt * 4,
    palm[2] + (core[2] - palm[2] + 21) * grasp + 45 * float - jolt * 7,
  );
  j.left.rotation.set(0.28 * grasp + 0.4 * float - 0.03 * jolt, -0.16 * grasp, -0.23 * grasp - 0.32 * float);
  j.thumb.rotation.x = 0.31 * grasp - 0.27 * float + 0.08 * jolt;
  j.right.rotation.x = -0.045 * impact + 0.09 * raise;
}
