import * as T from 'three';
import { buildWorld } from './world.js';
import { animateActor, animateViewModel, createActor, createViewModel } from './models.js';
import { WEAPONS } from './sim.js';

function disposeScene(scene) {
  const resources = new Set();
  scene.traverse((node) => {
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
  reload: a.reload ? 1 - a.reload / WEAPONS[a.weapon].reload : 0,
});

export class GameView {
  constructor(canvas, quality) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: quality > 0,
      powerPreference: 'high-performance',
    });
    this.renderer.autoClear = false;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.camera = new T.PerspectiveCamera(71, 1, 0.04, 300);
    this.overlay = new T.PerspectiveCamera(64, 1, 0.01, 5);
    this.hands = new T.Scene();
    const key = new T.DirectionalLight(0xffedcc, 2.2);
    key.position.set(-3, 5, -2);
    this.hands.add(new T.HemisphereLight(0xe2f0ff, 0x8d929e, 1.65), key);
    this.items = Object.keys(WEAPONS).map((_, i) => createViewModel(i));
    this.hands.add(...this.items);
    this.time = this.aim = this.swayX = this.swayY = 0;
    this.actors = Array.from({ length: 11 }, (_, i) => createActor(Math.floor(i / 5)));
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

  async load(map, quality) {
    this.clear();
    const scene = (this.scene = new T.Scene());
    this.resize(quality);
    await buildWorld(scene, map, this.renderer);
    scene.add(...this.actors);
    for (const fx of this.pool) {
      fx.life = 0;
      scene.add(fx.trail, fx.dust);
    }
    this.aim = 0;
  }

  clear() {
    if (!this.scene) return;
    // Actors and transient effects share geometry across deployments.
    this.scene.remove(...this.actors);
    for (const fx of this.pool) this.scene.remove(fx.trail, fx.dust);
    disposeScene(this.scene);
    this.scene = null;
    this.renderer.renderLists.dispose();
  }

  resize(quality) {
    this.renderer.shadowMap.enabled = quality > 0;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, [0.68, 1, 1.6][quality]));
    this.renderer.setSize(innerWidth, innerHeight, false);
    for (const cam of [this.camera, this.overlay]) {
      cam.aspect = innerWidth / innerHeight;
      cam.updateProjectionMatrix();
    }
  }

  shot({ agent, x, y, z, target }, view) {
    const fx = this.pool[this.effect++ % this.pool.length];
    fx.life = 0.14;
    const pos = fx.trail.geometry.attributes.position;
    const dx = Math.cos(agent.yaw) * 0.18,
      dz = Math.sin(agent.yaw) * 0.18;
    pos.setXYZ(0, agent.x + dx, 1.42, agent.z + dz);
    pos.setXYZ(1, x, y, z);
    pos.needsUpdate = true;
    fx.trail.frustumCulled = false;
    fx.trail.visible = agent !== view;
    fx.dust.position.set(x, y, z);
    fx.dust.visible = !target && y < 8;
  }

  draw(match, dt) {
    const { camera, renderer, overlay, actors } = this;
    const { view, agents, hostage } = match;
    this.time += dt;
    for (const a of agents) {
      const model = actors[a.id];
      model.visible = a !== view;
      if (!model.visible) continue;
      model.position.set(a.x, 0, a.z);
      model.rotation.y = -a.yaw;
      animateActor(model, state(a, this.time + a.id * 0.5));
    }
    actors[10].position.set(hostage.x, 0, hostage.z);
    actors[10].rotation.y = hostage.leader
      ? Math.atan2(hostage.x - hostage.leader.x, hostage.z - hostage.leader.z)
      : Math.PI;
    animateActor(actors[10], { time: this.time, speed: hostage.moving ? 4 : 0, dead: !hostage.hp });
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
    this.aim = T.MathUtils.damp(this.aim, view.aim && !view.reload ? 1 : 0, 17, dt);
    camera.position.set(view.x, 1.6 + (view.moving ? 0.014 * Math.sin(this.time * 18) : 0), view.z);
    camera.rotation.set(view.pitch + view.flash * 0.18, -view.yaw, 0, 'YXZ');
    camera.fov = 71 - 22 * this.aim;
    camera.updateProjectionMatrix();
    renderer.clear();
    renderer.render(this.scene, camera);
    if (!view.alive) return;
    const selected = Object.keys(WEAPONS).indexOf(view.weapon);
    this.items.forEach((item, i) => (item.visible = i === selected));
    animateViewModel(this.items[selected], {
      ...state(view, this.time),
      aim: this.aim,
      swayX: this.swayX,
      swayY: this.swayY,
    });
    this.swayX *= Math.exp(-dt * 12);
    this.swayY *= Math.exp(-dt * 12);
    renderer.clearDepth();
    renderer.render(this.hands, overlay);
  }
}
