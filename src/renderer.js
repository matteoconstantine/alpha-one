import * as T from 'three';
import { buildWorld } from './world.js';
import { animateActor, animateViewModel, createActor, createViewModel } from './models.js';
import { SPRINT_SPEED, WEAPONS } from './sim.js';
import { eyeHeight } from './spatial.js';
import { fieldBag } from './field-bag.js';
import { Cinema } from './post.js';
import { ViewMotion } from './view-motion.js';
import { MovingShadows } from './shadows.js';
import { atmosphere } from './atmosphere.js';
import { Impacts } from './impacts.js';

const { lerp, clamp } = T.MathUtils;
const equipment = Object.keys(WEAPONS);

function disposeScene(scene) {
  const resources = new Set();
  scene.traverse((node) => {
    if (node.isInstancedMesh) resources.add(node);
    if (node.shadow) resources.add(node.shadow);
    if (node.geometry) resources.add(node.geometry);
    if (!node.material) return;
    for (const material of [node.material].flat()) {
      resources.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
    }
  });
  resources.forEach((r) => r.dispose());
}

const state = (a, time) => ({
  time,
  speed: a.moving ? (a.aim ? 2.5 : 4) : 0,
  pitch: a.pitch,
  fire: a.flash / 0.065,
  dead: !a.alive,
  crouch: a.crouch,
  sprint: Number(a.sprint),
  action: Number(a.acting),
  reload: a.reload ? 1 - a.reload / WEAPONS[a.weapon].reload : 0,
});

// Recycle a handful of bright, tumbling brass particles in camera space.
class Brass {
  constructor(scene) {
    const lathe = new T.LatheGeometry(
      [
        [0, -1],
        [0.48, -1],
        [0.48, -0.85],
        [0.39, -0.81],
        [0.39, 0.96],
        [0.34, 1],
        [0.3, 0.92],
        [0.3, 0.6],
        [0, 0.6],
      ].map(([x, y]) => new T.Vector2(x, y)),
      10,
    );
    const metal = new T.MeshStandardMaterial({ color: 0xfbc366, metalness: 0.88, roughness: 0.21 });
    this.pool = Array.from({ length: 8 }, () => {
      const mesh = new T.Mesh(lathe, metal);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, velocity: new T.Vector3(), life: 0 };
    });
    this.next = 0;
  }
  clear() {
    for (const particle of this.pool) particle.mesh.visible = false;
  }
  emit(origin, index) {
    const p = this.pool[this.next++ % this.pool.length];
    origin.getWorldPosition(p.mesh.position);
    p.mesh.visible = true;
    p.life = 0.43;
    p.mesh.scale.set(0.012, index === 2 ? 0.022 : 0.014, 0.012);
    p.mesh.rotation.set(0.25, 0, 1.09);
    p.velocity.set(0.97 + 0.27 * Math.random(), 1.2 + 0.3 * Math.random(), 0.22);
  }
  step(dt) {
    for (const p of this.pool) {
      const { mesh, velocity } = p;
      if (!mesh.visible) continue;
      p.life -= dt;
      mesh.visible = p.life > 0;
      velocity.y -= dt * 10;
      mesh.position.addScaledVector(velocity, dt);
      mesh.rotation.x += dt * 17;
      mesh.rotation.z -= dt * 26;
    }
  }
}

// A single instanced contact layer grounds feet even where the sun is occluded.
function contacts(count) {
  const size = 64;
  const alpha = new Uint8Array(size * size);
  for (let i = 0; i < alpha.length; i++) {
    const r = Math.hypot((i % size) + 0.5 - size / 2, Math.floor(i / size) + 0.5 - size / 2);
    alpha[i] = 255 * Math.max(0, 1 - (r * 2) / size) ** 1.65;
  }
  const mask = new T.DataTexture(alpha, size, size, T.RedFormat);
  mask.magFilter = T.LinearFilter;
  mask.needsUpdate = true;
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(1.4, 1.12).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { mask: { value: mask } },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 vUv;
        void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform sampler2D mask;
        void main(){ gl_FragColor = vec4(.003,.005,.008,.78*texture2D(mask,vUv).r); }`,
    }),
    count,
  );
  mesh.frustumCulled = false;
  return mesh;
}

export class GameView {
  constructor(canvas, settings = {}) {
    this.settings = settings;
    this.renderer = new T.WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
    });
    this.renderer.autoClear = false;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    // Three r187 folds the former PCFSoft variant into radius-filtered PCF.
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.shadowMap.enabled = true;
    this.hdr =
      this.renderer.extensions.has('EXT_color_buffer_float') ||
      this.renderer.extensions.has('EXT_color_buffer_half_float');
    this.camera = new T.PerspectiveCamera(71, 1, 0.04, 300);
    this.toCamera = new T.Quaternion();
    this.overlay = new T.PerspectiveCamera(64, 1, 0.01, 5);
    this.hands = new T.Scene();
    this.key = new T.DirectionalLight(0xffedcc, 2.7);
    const rim = new T.DirectionalLight(0xd1deea, 1.38);
    rim.position.set(3, 1, -2);
    this.localFlash = new T.PointLight(0xffab58, 0, 1.55);
    this.worldFlash = new T.PointLight(0xff963e, 0, 5);
    this.remoteFlash = new T.PointLight(0xff963e, 0, 4.5);
    this.hands.add(new T.HemisphereLight(0xe2f0ff, 0xa58b76, 1.42), this.key, rim, this.localFlash);
    this.items = equipment.map((_, i) => createViewModel(i));
    this.hands.add(...this.items);
    this.brass = new Brass(this.hands);
    this.motion = new ViewMotion();
    this.time = 0;
    this.actors = Array.from({ length: 11 }, (_, i) => createActor(Math.floor(i / 5), i % 5));
    this.case = fieldBag();
    this.contacts = contacts(this.actors.length);
    this.contactMatrix = new T.Matrix4();
    this.poses = this.actors.map(() => ({ x: 0, z: 0, yaw: 0 }));
    this.pool = Array.from({ length: 24 }, () => {
      const trail = new T.Line(
        new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]),
        new T.LineBasicMaterial({ color: 0xffd78f, transparent: true, depthWrite: false }),
      );
      const dust = new T.Mesh(
        new T.IcosahedronGeometry(0.06),
        new T.MeshBasicMaterial({ color: 0xffcc80, transparent: true, depthWrite: false }),
      );
      return { trail, dust, life: 0 };
    });
    this.effect = 0;
  }

  async load(map, mode) {
    this.clear();
    const scene = (this.scene = new T.Scene());
    this.world = await buildWorld(scene, map, this.renderer, this.hands, this.hdr, mode);
    const { lights } = this.world;
    this.key.color.copy(lights.sun.color);
    lights.setShadowSize(Math.min(this.renderer.capabilities.maxTextureSize, 4096));
    this.shadows = new MovingShadows(scene, lights.sun, [...this.actors, this.case]);
    this.weather = atmosphere(scene, map);
    this.impacts = new Impacts(scene);
    if (this.hdr)
      this.post = new Cinema(
        this.renderer,
        scene,
        this.camera,
        this.hands,
        this.overlay,
        lights.sun,
        lights.haze,
      );
    scene.add(...this.actors, this.contacts, this.case, this.worldFlash, this.remoteFlash);
    this.resize();
    for (const fx of this.pool) {
      scene.add(fx.trail, fx.dust);
    }
  }

  clear() {
    if (!this.scene) return;
    this.shadows.dispose();
    this.impacts = null;
    this.weather = null;
    this.post?.dispose();
    this.post = null;
    this.world?.lights.dispose();
    this.world = null;
    // Actors and transient effects share geometry across deployments.
    this.scene.remove(...this.actors, this.contacts, this.case, this.worldFlash, this.remoteFlash);
    for (const fx of this.pool) this.scene.remove(fx.trail, fx.dust);
    disposeScene(this.scene);
    this.scene = null;
    this.renderer.renderLists.dispose();
  }

  resize() {
    if (!this.world) return;
    const { renderer } = this;
    const width = Math.max(1, innerWidth),
      height = Math.max(1, innerHeight);
    // Use the full renderer on every deployment. Bound the intermediate HDR
    // targets on HiDPI and ultrawide displays, including viewport resizes.
    const scale = Math.min(
      devicePixelRatio,
      1.6,
      Math.sqrt(4_200_000 / (width * height)),
      renderer.capabilities.maxTextureSize / Math.max(width, height),
    );
    renderer.setDrawingBufferSize(width, height, scale);
    const size = renderer.getDrawingBufferSize(new T.Vector2());
    this.post?.resize(size.x, size.y);
    this.world.resizeWater(size.x, size.y, this.hdr);
    for (const cam of [this.camera, this.overlay]) {
      cam.aspect = width / height;
      cam.updateProjectionMatrix();
    }
  }

  // The simulation ticks at 60 Hz. Retain just one previous snapshot so
  // actor translation can be interpolated without adding latency to look.
  captureTick(match) {
    for (let i = 0; i < match.bodies.length; i++) {
      const a = match.bodies[i];
      const prev = this.poses[i];
      prev.x = a.x;
      prev.z = a.z;
      prev.yaw = a.yaw;
      prev.eye = eyeHeight(a);
    }
  }

  follow(view) {
    this.following = view;
    this.motion.reset();
    this.brass.clear();
    this.eject = false;
    this.worldFlash.intensity = this.localFlash.intensity = 0;
  }

  startRound(match) {
    this.follow(match.view);
    this.captureTick(match);
    this.scene.userData.refreshWater = true;
    this.remoteFlash.intensity = 0;
    for (const fx of this.pool) fx.life = 0;
    this.impacts?.clear();
  }

  shot(event, view) {
    const { agent, x, y, z, target } = event;
    this.impacts?.emit(event);
    const fx = this.pool[this.effect++ % this.pool.length];
    fx.life = 0.14;
    const pos = fx.trail.geometry.attributes.position;
    const dx = Math.cos(agent.yaw) * 0.18,
      dz = Math.sin(agent.yaw) * 0.18;
    pos.setXYZ(0, agent.x + dx, eyeHeight(agent) - 0.18, agent.z + dz);
    pos.setXYZ(1, x, y, z);
    pos.needsUpdate = true;
    fx.trail.frustumCulled = false;
    fx.trail.visible = agent !== view;
    fx.dust.position.set(x, y, z);
    fx.dust.visible = !target && y < 8;
    const local = agent === view;
    const flash = local ? this.worldFlash : this.remoteFlash;
    const ahead = 0.55 * Math.cos(agent.pitch);
    flash.position.set(
      agent.x + dx + ahead * Math.sin(agent.yaw),
      eyeHeight(agent) - 0.15 + 0.55 * Math.sin(agent.pitch),
      agent.z + dz - ahead * Math.cos(agent.yaw),
    );
    if (local) {
      if (agent !== this.following) this.follow(agent);
      this.motion.fire(agent.weapon);
      this.eject = true;
    } else flash.intensity = 7.5;
  }

  draw(match, dt, alpha = 1, yaw = match.view.yaw, pitch = match.view.pitch) {
    const { camera, renderer, overlay, actors, motion } = this;
    const { view, agents, hostage, bomb } = match;
    if (view !== this.following) this.follow(view);
    this.time += dt;
    this.scene.userData.elapsed = this.time;
    this.world.lights.drift(this.time);
    this.impacts?.step(dt);
    for (const a of agents) {
      const model = actors[a.id];
      model.visible = a !== view;
      if (!model.visible) continue;
      const prev = this.poses[a.id];
      model.position.set(lerp(prev.x, a.x, alpha), 0, lerp(prev.z, a.z, alpha));
      const delta = a.yaw - prev.yaw;
      model.rotation.y = -prev.yaw - alpha * Math.atan2(Math.sin(delta), Math.cos(delta));
      animateActor(model, state(a, this.time + a.id * 0.5));
    }
    actors[10].visible = !!hostage;
    if (hostage) {
      actors[10].position.set(
        lerp(this.poses[10].x, hostage.x, alpha),
        0,
        lerp(this.poses[10].z, hostage.z, alpha),
      );
      actors[10].rotation.y = hostage.leader
        ? Math.atan2(hostage.x - hostage.leader.x, hostage.z - hostage.leader.z)
        : Math.PI;
      animateActor(actors[10], { time: this.time, speed: hostage.moving ? 4 : 0, dead: !hostage.hp });
    }
    this.case.visible = !!bomb?.position;
    if (this.case.visible) this.case.position.set(bomb.position.x, 0.01, bomb.position.z);
    this.contacts.count = 0;
    for (const actor of actors) {
      if (!actor.visible) continue;
      const { x, z } = actor.position;
      this.contacts.setMatrixAt(this.contacts.count++, this.contactMatrix.makeTranslation(x, 0.012, z));
    }
    this.contacts.instanceMatrix.needsUpdate = true;
    for (const fx of this.pool) {
      fx.life -= dt;
      if (fx.life <= 0) {
        fx.trail.visible = fx.dust.visible = false;
        continue;
      }
      fx.dust.scale.setScalar(1 + (0.14 - fx.life) * 12);
      fx.dust.position.y += dt * 0.48;
      fx.dust.material.opacity = fx.life * 5;
      fx.trail.material.opacity = Math.max(0, fx.life - 0.065) * 6;
    }
    const prev = this.poses[view.id];
    const vx = (view.x - prev.x) * 60,
      vz = (view.z - prev.z) * 60;
    const speed = view.moving ? Math.min(Math.hypot(vx, vz), SPRINT_SPEED) : 0;
    const strafe = (vx * Math.cos(view.yaw) + vz * Math.sin(view.yaw)) / Math.max(1, speed);
    motion.update(dt, view, speed, clamp(strafe, -1, 1));
    const { aim, stride, kick, flash, sprint, action } = motion;
    const steady = this.settings.steady;
    const weight = steady ? 0 : (motion.speed / 4.8) * (1 - aim * 0.89);
    const bob = Math.cos(2 * stride) * (0.009 + 0.012 * sprint) * weight;
    const roll = -0.014 * motion.strafe * (1 - 0.7 * aim) + Math.sin(stride) * 0.007 * weight - kick * 0.004;
    const rise = view.recoil * 0.65 + (steady ? 0 : kick * (0.017 - 0.009 * aim));
    camera.position.set(
      lerp(prev.x, view.x, alpha),
      lerp(prev.eye, eyeHeight(view), alpha) + bob,
      lerp(prev.z, view.z, alpha),
    );
    camera.rotation.set(clamp(pitch + rise, -1.56, 1.56), -yaw, steady ? 0 : roll, 'YXZ');
    camera.fov = motion.fov + ((this.settings.fov ?? 71) - 71 - (steady ? sprint * 3 : 0)) * (1 - aim);
    camera.updateProjectionMatrix();
    this.weather?.(this.time, camera);
    this.worldFlash.intensity = flash * 12;
    if (view.alive) {
      const selected = equipment.indexOf(view.weapon);
      this.items.forEach((item, i) => (item.visible = i === selected));
      const item = this.items[selected];
      animateViewModel(item, {
        ...state(view, this.time),
        aim,
        stride,
        sprint,
        action,
        kick,
        fire: flash,
        speed: steady ? 0 : motion.speed,
        strafe: steady ? 0 : motion.strafe,
        swayX: steady ? 0 : motion.swayX,
        swayY: steady ? 0 : motion.swayY,
      });
      // The hands are in camera space. Rotate key and probe back into that
      // space so specular highlights move when turning toward the sun.
      this.toCamera.copy(camera.quaternion).invert();
      this.hands.environmentRotation.setFromQuaternion(this.toCamera);
      this.key.position.copy(this.world.lights.direction).applyQuaternion(this.toCamera);
      this.localFlash.intensity = flash * 0.54;
      const { flare, eject } = item.userData.joints;
      if (flash) flare.getWorldPosition(this.localFlash.position);
      if (this.eject) {
        this.brass.emit(eject, selected);
        this.eject = false;
      }
    }
    this.shadows.draw(renderer, this.scene);
    if (this.post) this.post.draw(dt, view.alive, aim);
    else {
      renderer.clear();
      renderer.render(this.scene, camera);
      if (view.alive) {
        renderer.clearDepth();
        renderer.render(this.hands, overlay);
      }
    }
    this.brass.step(dt);
    motion.settle(dt);
    this.remoteFlash.intensity = Math.max(0, this.remoteFlash.intensity - dt * 140);
  }
}
