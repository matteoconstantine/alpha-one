import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { decals, labels } from './viewmodel-ink.js';

const { abs, sin, cos, PI, max } = Math;
const finishes = [
  'paint',
  'metal',
  'polymer',
  'cloth',
  'grip',
  'weave',
  'leather',
  'glass',
  'walnut',
  'oxide',
  'suede',
  'canvas',
];
const decalY = 3 * 256;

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

// The people and close-up props share a single, entirely lit surface. Three
// rows of material swatches and one of cloth patches, in the same UV space.
function surface() {
  if (typeof document === 'undefined') return new T.MeshStandardMaterial({ vertexColors: true });
  const size = 1024;
  const orm = new Uint8ClampedArray(size * size * 4);
  const normals = new Uint8ClampedArray(orm.length);
  let seed = 761;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const map = texture((ctx) => {
    const relief = new Float32Array(size * (decalY + 2));
    const image = ctx.createImageData(size, decalY);
    for (let y = 0; y < decalY; ++y) {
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
        const finish = finishes[(x >> 8) + (y >> 8) * 4];
        switch (finish) {
          case 'metal': {
            // Streaks of polish across the directional brushing
            const rub = sin(x * 0.042 + y * 0.061) * cos(y * 0.041 + 1.8 * sin(0.11 * x));
            tone = 225 + brush + grain * 24 + rub * 12;
            height = brush * 0.43 + grain * 7;
            metal = 183 + rub * 23;
            rough = 94 + brush + speck * 31 + rub * 26;
            break;
          }
          case 'polymer':
            tone = 226 + grain * 26 + speck * 10;
            height = grain * 12;
            metal = 9;
            rough = 155 + speck * 39;
            break;
          case 'leather': {
            const fold = cos(y * 0.33 + sin(x * 0.16) + 0.63 * cos(0.61 * y + 0.23 * x));
            const crease = max(0, 1 - 8 * abs(fold));
            tone = 219 + grain * 48 + 11 * fold - crease * 57;
            height = grain * 21 - crease * 22 + 6 * fold;
            metal = 0;
            rough = 148 + speck * 41 + crease * 36 - 18 * fold;
            break;
          }
          case 'cloth':
          case 'weave': {
            const thread =
              finish === 'cloth'
                ? sin(x * 1.57) * cos(y * 1.57) - (x % 28 < 2 || y % 28 < 2 ? 1.12 : 0)
                : sin((x + ((x >> 4) % 2 ? y : -y)) * 1.26) + 0.45 * sin(y * 1.57);
            height = thread * 14 + grain * 14;
            tone = 217 + thread * 28 + grain * 35;
            metal = 0;
            rough = 205 + thread * 14;
            break;
          }
          case 'grip': {
            const a = ((x + ((y >> 3) % 2) * 4) % 8) - 4,
              b = (y % 8) - 4;
            const pad = Math.min(1, max(0, (11 - a * a - b * b) / 6));
            height = pad * 21 + grain * 18;
            tone = 188 + pad * 25 + grain * 37;
            metal = 0;
            rough = 178 - pad * 24;
            break;
          }
          case 'glass':
            height = 0;
            tone = 240 + brush * 0.15;
            metal = 153;
            rough = 34;
            break;
          case 'walnut': {
            // Distort the long grain around darker knots in the timber.
            const flow = y + 8 * sin(x * 0.025 + y * 0.063) + sin(x * 0.113 + y * 0.27);
            const fiber = sin(flow * 0.67 + 3 * sin(flow * 0.16)) + 0.58 * sin(flow * 1.84);
            tone = 202 + fiber * 27 + 21 * cos(flow * 0.19) + grain * 37;
            height = fiber * 4 + grain * 7;
            metal = 0;
            rough = 109 + fiber * 15 + speck * 37;
            break;
          }
          case 'oxide':
          case 'suede':
          case 'canvas': {
            // Soft rubbed patches appear in the gloss as well as the dye.
            const aged = sin(0.17 * x + sin(y * 0.29)) * cos(0.19 * y) + sin(x * 0.065 + y * 0.041);
            const stitch = finish === 'canvas' ? cos(x * 1.9) * sin(y * 1.5) : 0;
            const hard = finish === 'oxide';
            tone = 221 + 13 * aged + 36 * stitch + grain * (hard ? 35 : 52);
            height = hard ? brush * 0.38 + grain * 10 : grain * 23 + stitch * 15;
            metal = hard ? 106 + aged * 26 : 0;
            rough = (hard ? 119 : 211) - aged * 21 + speck * 39;
            break;
          }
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
      const plain = p >= size * decalY;
      if (plain) orm[i + 1] = 174;
      normals[i] = plain ? 128 : 128 + relief[j - 1] - relief[j + 1];
      normals[i + 1] = plain ? 128 : 128 + relief[j + size] - relief[j - size];
      normals[i + 2] = normals[i + 3] = orm[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    // Broken hairlines and scattered paint chips, deterministic across rounds.
    for (const sample of [0, 1, 2, 6, 8, 9, 10]) {
      for (let i = 0; i < 230; i++) {
        const x = (sample % 4) * 256 + random() * 240;
        const y = Math.floor(sample / 4) * 256 + random() * 256;
        ctx.strokeStyle = i % 3 ? '#ffffff8c' : '#28201980';
        ctx.lineWidth = random() * 1.35 + 0.3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + random() ** 5 * 22 + 1, y + (random() - 0.5) * 7);
        ctx.stroke();
      }
    }
    decals(ctx, decalY, random);
  }, size);
  const packed = dataMap(new Uint8Array(orm.buffer), size);
  return new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    metalness: 1,
    roughness: 1,
    metalnessMap: packed,
    roughnessMap: packed,
    normalMap: dataMap(new Uint8Array(normals.buffer), size),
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

// Inset the six faces of a box, then bridge neighboring faces and cap the
// corners. Sharing the face normals rounds the highlights over each bevel
// without tessellating the flats (24 vertices and 44 triangles).
function chamferedBox(w, h, d, radius) {
  const g = new T.BoxGeometry(w, h, d);
  if (!radius) return g;
  const r = Math.min(radius, 0.48 * Math.min(w, h, d));
  const { position, normal } = g.attributes;
  const corners = Array.from({ length: 8 }, () => []);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const corner = (x > 0 ? 1 : 0) | (y > 0 ? 2 : 0) | (z > 0 ? 4 : 0);
    const axis = normal.getX(i) ? 0 : normal.getY(i) ? 1 : 2;
    corners[corner][axis] = i;
    position.setXYZ(
      i,
      x - (axis === 0 ? 0 : Math.sign(x) * r),
      y - (axis === 1 ? 0 : Math.sign(y) * r),
      z - (axis === 2 ? 0 : Math.sign(z) * r),
    );
  }
  const index = [...g.index.array];
  for (const [mask, a] of corners.entries()) {
    const odd = mask === 1 || mask === 2 || mask === 4 || mask === 7;
    index.push(a[0], a[odd ? 1 : 2], a[odd ? 2 : 1]);
    for (let axis = 0; axis < 3; axis++) {
      const bit = 1 << axis;
      if (mask & bit) continue;
      const b = corners[mask | bit];
      const l = (axis + (odd ? 2 : 1)) % 3,
        r = (axis + (odd ? 1 : 2)) % 3;
      index.push(a[l], a[r], b[r], b[r], b[l], a[l]);
    }
  }
  return g.setIndex(index);
}

let sharedSurface;
// Keep the indexed vertices of curved fabric, dials, fingers, etc. Flat
// hard-surface panels use a planar projection for each side of the extrusion.
export function batch(parent, close = false) {
  const parts = [];
  function add(g, tint, x, y, z, rotation = [], cloth = false, label) {
    const { position, normal, uv } = g.attributes;
    const [hex, kind] = Array.isArray(tint) ? tint : [tint, cloth ? 'cloth' : 'paint'];
    const sample = max(0, finishes.indexOf(kind));
    const metal = kind === 'metal' || kind === 'oxide';
    const profile = g.type === 'ExtrudeGeometry';
    const wrap = !profile && g.type !== 'BoxGeometry';
    const ink = new T.Color(hex);
    const colors = new Float32Array(position.count * 3);
    g.computeBoundingBox();
    const center = g.boundingBox.getCenter(new T.Vector3());
    const span = g.boundingBox.getSize(new T.Vector3());
    const scale = 0.22 / max(span.x, span.y, span.z, close ? 62 : 0.28);
    const u0 = ((sample % 4) + 0.5) / 4,
      v0 = 1 - (Math.floor(sample / 4) + 0.5) / 4;
    for (let i = 0; i < position.count; i++) {
      const nx = abs(normal.getX(i)),
        ny = abs(normal.getY(i)),
        nz = abs(normal.getZ(i));
      const lip = profile && nz > 0.1 && nz < 0.9;
      // Broad rubbed flats, exposed alloy along high spots, darker cut edges.
      const rubbed = lip ? 0.65 + 0.35 * cos(position.getX(i) * 0.38 + position.getY(i) * 0.7) : 0;
      const relief = rubbed * (metal ? 0.15 : 0.032);
      const shade =
        (1 + normal.getY(i) * (wrap ? 0.04 : 0.13) + rubbed * 0.23) * (profile && nz < 0.1 ? 0.82 : 1);
      colors[i * 3] = ink.r * shade + relief;
      colors[i * 3 + 1] = ink.g * shade + relief;
      colors[i * 3 + 2] = ink.b * shade + relief;
      if (label !== undefined) {
        uv.setXY(
          i,
          ((label % 4) + 0.01 + uv.getX(i) * 0.98) / 4,
          1 - (decalY + 5 + Math.floor(label / 4) * 64 + (1 - uv.getY(i)) * 54) / 1024,
        );
      } else if (wrap) {
        uv.setXY(i, u0 + (uv.getX(i) - 0.5) * 0.22, v0 + (uv.getY(i) - 0.5) * 0.22);
      } else {
        const dx = position.getX(i) - center.x,
          dy = position.getY(i) - center.y;
        const dz = position.getZ(i) - center.z;
        uv.setXY(
          i,
          u0 + (nx > ny && nx > nz ? dz : dx) * scale,
          v0 + (ny > nx && ny >= nz ? dz : dy) * scale,
        );
      }
    }
    if (!g.index) g.setIndex(Array.from({ length: position.count }, (_, i) => i));
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    if (rotation.length) g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation)));
    parts.push(g.translate(x, y, z));
  }
  return {
    add,
    block(c, x, y, z, w, h, d, r = 0, rot, cloth) {
      add(chamferedBox(w, h, d, r), c, x, y, z, rot, cloth);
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
