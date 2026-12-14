import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
const labels = ['mesh', 'seam', 'A1', 'ALLIES', 'CIVIL'];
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

function decals(ctx) {
  ctx.fillStyle = '#1b1b17';
  ctx.fillRect(0, decalY, 1024, 256);
  for (const [i, text] of labels.entries()) {
    ctx.save();
    ctx.translate((i % 4) * 256, decalY + 16 + Math.floor(i / 4) * 128);
    ctx.fillStyle = '#eeeadd';
    if (text === 'seam') {
      for (let y = 0; y < 2; y++) {
        for (let x = 9; x < 245; x += 19) ctx.fillRect(x, 12 + y * 65, 13, 7);
      }
    } else if (text === 'mesh') {
      ctx.fillStyle = '#787f83';
      for (let y = 10; y < 90; y += 12) {
        for (let x = 12; x < 244; x += 12) ctx.fillRect(x, y, 5, 5);
      }
    } else {
      ctx.textAlign = 'center';
      ctx.font = '900 72px sans-serif';
      ctx.fillText(text, 128, 74, 224);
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
          case 'metal': // Directional satin brushing
            tone = 221 + brush + grain * 31;
            height = brush * 0.55 + grain * 6;
            metal = 193;
            rough = 101 + brush * 2.2 + speck * 38;
            break;
          case 'polymer':
          case 'leather':
            tone = 224 + grain * 42 + speck * 12;
            height = grain * (finish === 'leather' ? 33 : 23);
            metal = 9;
            rough = (finish === 'leather' ? 165 : 148) + speck * 46;
            break;
          case 'cloth':
          case 'weave': {
            const thread =
              finish === 'cloth'
                ? sin(x * 1.05) * cos(y * 1.05) - (x % 40 < 2 || y % 40 < 2 ? 0.65 : 0)
                : sin((x + ((x >> 3) % 2 ? y : -y)) * 0.79);
            height = thread * 13 + grain * 14;
            tone = 215 + thread * 19 + grain * 37;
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
            const flow = y + 4 * sin(x * 0.033 + y * 0.049) + sin(x * 0.118 + y * 0.127);
            const fiber = sin(flow * 0.47 + 3 * sin(flow * 0.13)) + 0.45 * sin(flow * 1.81);
            tone = 194 + fiber * 27 + 19 * cos(flow * 0.19) + grain * 37;
            height = fiber * 5 + grain * 8;
            metal = 0;
            rough = 137 + fiber * 9 + speck * 41;
            break;
          }
          case 'oxide':
          case 'suede':
          case 'canvas': {
            // Soft rubbed patches appear in the gloss as well as the dye.
            const aged = sin(0.17 * x + sin(y * 0.29)) * cos(0.19 * y) + sin(x * 0.065 + y * 0.041);
            const stitch = finish === 'canvas' ? cos(x * 1.9) * sin(y * 1.5) : 0;
            const hard = finish === 'oxide';
            tone = 215 + 15 * aged + 30 * stitch + grain * (hard ? 44 : 61);
            height = hard ? brush * 0.48 + grain * 12 : grain * 29 + stitch * 15;
            metal = hard ? 148 + aged * 22 : 0;
            rough = (hard ? 132 : 211) - aged * 18 + speck * 51;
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
      if (plain) orm[i + 1] = 201;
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
        ctx.strokeStyle = i % 3 ? '#ffffff8c' : '#28201966';
        ctx.lineWidth = random() * 1.6 + 0.3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + random() ** 5 * 22 + 1, y + (random() - 0.5) * 7);
        ctx.stroke();
      }
    }
    decals(ctx);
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

let sharedSurface;
// Merge the rigid pieces of each joint. Project each face separately to
// preserve the scale and direction of the microtexture on thin, long panels.
export function batch(parent, close = false) {
  const parts = [];
  function add(geometry, tint, x, y, z, rotation = [], cloth = false, label) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const { position, normal, uv } = g.attributes;
    const [hex, kind] = Array.isArray(tint) ? tint : [tint, cloth ? 'cloth' : 'paint'];
    const sample = max(0, finishes.indexOf(kind));
    const metal = kind === 'metal' || kind === 'oxide';
    const wrap =
      geometry.type === 'LatheGeometry' ||
      geometry.type === 'CylinderGeometry' ||
      geometry.type === 'TubeGeometry' ||
      geometry.type === 'SphereGeometry';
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
      const relief = metal ? edge * 0.11 : 0;
      const inset = geometry.type === 'ExtrudeGeometry' && nz < 0.1;
      const shade = (0.94 + normal.getY(i) * 0.13 + edge * 0.48) * (inset ? 0.64 : 1);
      colors[i * 3] = ink.r * shade + relief;
      colors[i * 3 + 1] = ink.g * shade + relief;
      colors[i * 3 + 2] = ink.b * shade + relief;
      if (label !== undefined) {
        uv.setXY(
          i,
          ((label % 4) + 0.01 + uv.getX(i) * 0.98) / 4,
          1 - (decalY + 18 + Math.floor(label / 4) * 128 + (1 - uv.getY(i)) * 92) / 1024,
        );
      } else if (wrap) {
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
