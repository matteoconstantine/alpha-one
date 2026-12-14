import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { abs, sin, cos, PI, max } = Math;
const finishes = ['paint', 'metal', 'polymer', 'cloth', 'grip', 'weave', 'leather', 'glass'];
// These swatches are converted to linear light for the HDR overlay.
const lights = [0xff811c, 0xbdff46, 0x29edff, 0xff5335];
const labels = [
  'ARC–9',
  'VEKTOR',
  'ATLAS',
  'A1',
  'RESCUE',
  '///',
  'CIVIL',
  'A // 01',
  '09',
  'serial',
  'hatch',
  'seam',
  'mesh',
  'chevron',
];

export function texture(paint, size = 1024) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'), size);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function decals(ctx, random) {
  ctx.fillStyle = '#11161b';
  ctx.fillRect(0, 512, 1024, 512);
  for (const [i, text] of labels.entries()) {
    ctx.save();
    ctx.translate((i % 4) * 256, 576 + Math.floor(i / 4) * 96);
    ctx.fillStyle = '#f7faf8';
    if (text === 'serial') {
      for (let x = 10; x < 245; x += 4) ctx.fillRect(x, 12, 1 + random() * 3, 40);
      ctx.font = 'bold 21px monospace';
      ctx.fillText('A1  /  KX-04  •  71', 11, 79);
    } else if (text === 'hatch') {
      ctx.transform(1, 0, -0.55, 1, 0, 0);
      for (let x = 0; x < 300; x += 39) ctx.fillRect(x, 9, 20, 78);
    } else if (text === 'seam') {
      for (let y = 0; y < 2; y++) {
        for (let x = 9; x < 245; x += 19) ctx.fillRect(x, 12 + y * 65, 13, 7);
      }
    } else if (text === 'mesh') {
      ctx.fillStyle = '#787f83';
      for (let y = 10; y < 90; y += 12) {
        for (let x = 12; x < 244; x += 12) ctx.fillRect(x, y, 5, 5);
      }
    } else if (text === 'chevron') {
      ctx.lineWidth = 15;
      ctx.strokeStyle = 'white';
      for (let x = 24; x <= 200; x += 55) {
        ctx.beginPath();
        ctx.moveTo(x, 16);
        ctx.lineTo(x + 32, 48);
        ctx.lineTo(x, 80);
        ctx.stroke();
      }
    } else {
      ctx.textAlign = 'center';
      ctx.font = '900 72px sans-serif';
      if (i < 3) {
        ctx.font = 'bold 18px monospace';
        ctx.fillText('A L P H A    /    0 1', 128, 81);
        ctx.font = '900 italic 58px sans-serif';
      }
      ctx.fillText(text, 128, i < 3 ? 54 : 74, 224);
    }
    ctx.restore();
  }
}

function dataMap(data, size) {
  const map = new T.DataTexture(data, size, size);
  map.flipY = true;
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

// Every opaque part uses the same three high-resolution maps and a tiny
// emission palette. Top 4x2 cells: material samples. Below: lights and decals.
function surface() {
  if (typeof document === 'undefined') return new T.MeshStandardMaterial({ vertexColors: true });
  const size = 1024;
  const orm = new Uint8ClampedArray(size * size * 4);
  const normals = new Uint8ClampedArray(orm.length);
  let seed = 761;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const map = texture((ctx) => {
    const relief = new Float32Array((size * size) / 2 + size * 2);
    const image = ctx.createImageData(size, size / 2);
    for (let y = 0; y < size / 2; ++y) {
      const brush = (random() - 0.5) * 18;
      for (let x = 0; x < size; ++x) {
        const p = x + y * size,
          i = 4 * p;
        const grain = random() - 0.5,
          speck = random() - 0.5;
        let tone = 237 + grain * 28,
          rough = 109 + speck * 37,
          metal = 42,
          height = grain * 11;
        switch (Math.floor(x / 256) + (y >= 256 ? 4 : 0)) {
          case 1: // Directional satin brushing
            tone = 221 + brush + grain * 31;
            height = brush * 0.95 + grain * 6;
            metal = 212;
            rough = 83 + brush * 2.2 + speck * 38;
            break;
          case 2:
          case 6: // Stippled polymer / soft hide
            tone = 224 + grain * 42 + speck * 12;
            height = grain * (y < 256 ? 27 : 42);
            metal = 9;
            rough = (y < 256 ? 146 : 175) + speck * 46;
            break;
          case 3: // Ripstop
          case 5: {
            // Herringbone composite
            const fabric = y < 256;
            const thread = fabric
              ? sin(x * 1.05) * cos(y * 1.05) - (x % 40 < 2 || y % 40 < 2 ? 0.65 : 0)
              : sin((x + ((x >> 3) % 2 ? y : -y)) * 0.79);
            height = thread * (fabric ? 19 : 10) + grain * 14;
            tone = 215 + thread * (fabric ? 24 : 13) + grain * 37;
            metal = fabric ? 0 : 65;
            rough = (fabric ? 205 : 128) + thread * 14;
            break;
          }
          case 4: {
            const a = ((x + ((y >> 3) % 2) * 4) % 8) - 4,
              b = (y % 8) - 4;
            const pad = Math.min(1, max(0, (11 - a * a - b * b) / 6));
            height = pad * 21 + grain * 18;
            tone = 188 + pad * 25 + grain * 37;
            metal = 0;
            rough = 178 - pad * 24;
            break;
          }
          case 7:
            height = 0;
            tone = 240 + brush * 0.15;
            metal = 153;
            rough = 34;
            break;
        }
        relief[p + size] = height;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = tone;
        image.data[i + 3] = 255;
        orm[i + 1] = rough;
        orm[i + 2] = metal;
      }
    }
    for (let p = 0; p < size * size; p++) {
      const i = p * 4,
        j = p + size;
      const plain = p >= (size * size) / 2;
      if (plain) orm[i + 1] = 134;
      normals[i] = plain ? 128 : 128 + relief[j - 1] - relief[j + 1];
      normals[i + 1] = plain ? 128 : 128 + relief[j + size] - relief[j - size];
      normals[i + 2] = normals[i + 3] = orm[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    // Broken hairlines and scattered paint chips, deterministic across rounds.
    for (let i = 0; i < 530; i++) {
      const x = random() * 760,
        y = random() * 256;
      ctx.strokeStyle = i % 2 ? '#ffffff88' : '#23252b42';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + random() ** 5 * 36 + 1, y + (random() - 0.5) * 4);
      ctx.stroke();
    }
    decals(ctx, random);
  }, size);
  const emission = new Uint8Array(8 * 16 * 4);
  lights.forEach((hex, i) => {
    const c = new T.Color(hex);
    emission.set([c.r * 255, c.g * 255, c.b * 255, 255], 4 * (8 * 8 + i));
  });
  const emissiveMap = new T.DataTexture(emission, 8, 16);
  emissiveMap.flipY = true;
  emissiveMap.needsUpdate = true;
  const packed = dataMap(new Uint8Array(orm.buffer), size);
  return new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    metalness: 1,
    roughness: 1,
    metalnessMap: packed,
    roughnessMap: packed,
    normalMap: dataMap(new Uint8Array(normals.buffer), size),
    emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 1.8,
  });
}

export function joint(parent, name, x = 0, y = 0, z = 0) {
  const group = new T.Group();
  group.name = name;
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

const vectors = (points) => points.map(([x, y]) => new T.Vector2(x, y));
export function contour(points, holes = []) {
  const shape = new T.Shape(vectors(points));
  shape.holes = holes.map((p) => new T.Path(vectors(p)));
  return shape;
}

function extrude(points, holes, depth, bevel) {
  const geometry = new T.ExtrudeGeometry(contour(points, holes), {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  });
  return geometry.translate(0, 0, -depth / 2);
}

let sharedSurface;
// Merge the rigid pieces of each joint. Project each face separately to
// preserve the scale and direction of the microtexture on thin, long panels.
export function batch(parent, close = false) {
  const parts = [];
  function add(geometry, tint, x, y, z, rotation = [], cloth = false, label) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const { position, normal, uv } = g.attributes;
    const [hex, kind] = Array.isArray(tint) ? tint : [tint, cloth ? 'cloth' : 'paint'];
    const sample = finishes.indexOf(kind);
    const light = lights.indexOf(hex);
    const ink = new T.Color(hex);
    const colors = new Float32Array(position.count * 3);
    g.computeBoundingBox();
    const center = g.boundingBox.getCenter(new T.Vector3());
    const span = g.boundingBox.getSize(new T.Vector3());
    const scale = 0.22 / max(span.x, span.y, span.z, close ? 74 : 0.28);
    const u0 = ((sample % 4) + 0.5) / 4,
      v0 = 1 - (Math.floor(sample / 4) + 0.5) / 4;
    for (let i = 0; i < position.count; i++) {
      const nx = abs(normal.getX(i)),
        ny = abs(normal.getY(i)),
        nz = abs(normal.getZ(i));
      const edge = 1 - max(nx, ny, nz);
      const relief = kind === 'cloth' || kind === 'leather' || kind === 'grip' ? 0 : edge * 0.11;
      const inset = geometry.type === 'ExtrudeGeometry' && nz < 0.1;
      const shade = (0.94 + normal.getY(i) * 0.13 + edge * 0.48) * (inset ? 0.64 : 1);
      colors[i * 3] = ink.r * shade + relief;
      colors[i * 3 + 1] = ink.g * shade + relief;
      colors[i * 3 + 2] = ink.b * shade + relief;
      if (label !== undefined) {
        uv.setXY(
          i,
          ((label % 4) + 0.01 + uv.getX(i) * 0.98) / 4,
          1 - (578 + Math.floor(label / 4) * 96 + (1 - uv.getY(i)) * 92) / 1024,
        );
      } else if (light >= 0) {
        uv.setXY(i, (light + 0.5) / 8, 1 - 8.5 / 16);
      } else if (geometry.type === 'LatheGeometry' || geometry.type === 'CylinderGeometry') {
        uv.setXY(i, u0 + (uv.getX(i) - 0.5) * 0.22, v0 + (uv.getY(i) - 0.5) * 0.22);
      } else {
        const dx = position.getX(i) - center.x,
          dy = position.getY(i) - center.y;
        const dz = position.getZ(i) - center.z;
        const axis = i - (i % 3);
        const a = abs(normal.getX(axis)),
          b = abs(normal.getY(axis)),
          c = abs(normal.getZ(axis));
        uv.setXY(i, u0 + (a > b && a > c ? dz : dx) * scale, v0 + (b > a && b >= c ? dz : dy) * scale);
      }
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    if (rotation.length) g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation)));
    parts.push(g.translate(x, y, z));
  }
  return {
    add,
    block(c, x, y, z, w, h, d, r = 0, rot, cloth) {
      add(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), c, x, y, z, rot, cloth);
    },
    oval(c, x, y, z, w, h, d, rot, cloth) {
      add(new T.SphereGeometry(1, 12, 7).scale(w / 2, h / 2, d / 2), c, x, y, z, rot, cloth);
    },
    drum(c, x, y, z, r1, r2, h, rot, cloth, segments = close ? 16 : 10) {
      add(new T.CylinderGeometry(r1, r2, h, segments), c, x, y, z, rot, cloth);
    },
    // Side profiles use [z,y] pairs; end profiles use [x,y].
    panel(c, x, width, points, bevel = 1, holes) {
      add(extrude(points, holes, width, bevel), c, x, 0, 0, [0, -PI / 2]);
    },
    plate(c, z, depth, points, bevel = 1, holes) {
      add(extrude(points, holes, depth, bevel), c, 0, 0, z);
    },
    mark(text, c, x, y, z, w, h, angle = 0) {
      add(
        new T.PlaneGeometry(w, h),
        c,
        x,
        y,
        z,
        Array.isArray(angle) ? angle : [0, angle, 0],
        false,
        labels.indexOf(text),
      );
    },
    finish() {
      const mesh = new T.Mesh(mergeGeometries(parts), (sharedSurface ??= surface()));
      mesh.castShadow = mesh.receiveShadow = !close;
      parent.add(mesh);
    },
  };
}
