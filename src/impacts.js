import * as T from 'three';

const colors = { metal: 0xffd27a, wood: 0xc4a06a, stone: 0xcfc6b4, water: 0xb9e4ee };

function scorch() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, '#1a140fcc');
  g.addColorStop(0.45, '#3a2a1a66');
  g.addColorStop(1, '#0000');
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export class Impacts {
  constructor(scene) {
    this.scene = scene;
    this.decalMap = scorch();
    this.decals = Array.from({ length: 36 }, () => {
      const mesh = new T.Mesh(
        new T.PlaneGeometry(0.16, 0.16),
        new T.MeshBasicMaterial({
          map: this.decalMap,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      );
      mesh.visible = false;
      scene.add(mesh);
      return mesh;
    });
    this.bits = Array.from({ length: 48 }, () => {
      const mesh = new T.Mesh(
        new T.IcosahedronGeometry(0.025),
        new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
      );
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, velocity: new T.Vector3(), life: 0 };
    });
    this.nextDecal = 0;
    this.nextBit = 0;
    this.normal = new T.Vector3();
    this.up = new T.Vector3(0, 1, 0);
  }

  emit(shot) {
    if (shot.target || !shot.surface || shot.y > 8) return;
    const decal = this.decals[this.nextDecal++ % this.decals.length];
    this.normal.set(shot.nx ?? 0, shot.ny ?? 1, shot.nz ?? 0);
    if (this.normal.lengthSq() < 0.01) this.normal.set(0, 1, 0);
    this.normal.normalize();
    decal.visible = true;
    decal.position.set(shot.x, shot.y, shot.z).addScaledVector(this.normal, 0.012);
    decal.lookAt(decal.position.clone().add(this.normal));
    decal.scale.setScalar(shot.surface === 'water' ? 1.4 : 1);
    for (let i = 0; i < (shot.surface === 'metal' ? 5 : 3); i++) {
      const bit = this.bits[this.nextBit++ % this.bits.length];
      bit.life = shot.surface === 'metal' ? 0.28 : 0.42;
      bit.mesh.visible = true;
      bit.mesh.material.color.setHex(colors[shot.surface] ?? colors.stone);
      bit.mesh.material.opacity = 1;
      bit.mesh.position.copy(decal.position);
      bit.velocity
        .copy(this.normal)
        .multiplyScalar(1.1 + Math.random())
        .add(new T.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5));
    }
  }

  clear() {
    for (const mesh of this.decals) mesh.visible = false;
    for (const bit of this.bits) bit.mesh.visible = false;
  }

  step(dt) {
    for (const bit of this.bits) {
      if (!bit.mesh.visible) continue;
      bit.life -= dt;
      bit.mesh.visible = bit.life > 0;
      bit.velocity.y -= dt * 9;
      bit.mesh.position.addScaledVector(bit.velocity, dt);
      bit.mesh.material.opacity = Math.max(0, bit.life * 2.4);
    }
  }
}
