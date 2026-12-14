import * as THREE from 'three';
import { EXIT_RADIUS, SITE_RADIUS } from './sim.js';
import { skies, lightSite } from './lighting.js';
import { loadSurfaces, siteMaterial, wetGround } from './surfaces.js';
import { dressSite } from './scenery.js';
import { facades, shop } from './buildings.js';

const tau = Math.PI * 2;
const steel = 0x39464a,
  trim = 0xadb4b0,
  yellow = 0xd79a37,
  ink = 0x17252a;

function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function canvas(w, h = w) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return el.getContext('2d');
}

function texture(ctx, aniso) {
  const tex = new THREE.CanvasTexture(ctx.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

// Build a seamless octave of noise with wrapped edge pixels before scaling.
function noise(ctx, size, amount, rand) {
  const src = canvas(size + 2);
  const image = src.createImageData(size + 2, size + 2);
  const row = Array.from({ length: size * size }, () => rand() * 255);
  for (let i = 0; i < image.data.length / 4; i++) {
    const v = row[(Math.floor(i / (size + 2)) % size) * size + ((i % (size + 2)) % size)];
    image.data.set([v, v, v, 255], i * 4);
  }
  src.putImageData(image, 0, 0);
  ctx.globalAlpha = amount;
  ctx.drawImage(src.canvas, 1, 1, size, size, 0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.globalAlpha = 1;
}

// Wear away just the paint, not the paving beneath it. Use a separate stream
// so switching objectives never changes the site, its puddles or its skyline.
function marking(ctx, { x, z, id }, radius) {
  const stamp = canvas(384);
  const rand = random(8421);
  const pigment = id ? '#bf4e26' : '#276451';
  stamp.translate(192, 192);
  stamp.beginPath();
  stamp.arc(0, 0, 180, 0, tau);
  stamp.lineWidth = 18;
  stamp.strokeStyle = pigment;
  stamp.stroke();
  stamp.strokeStyle = '#fff3cd';
  stamp.lineWidth = 8;
  stamp.stroke();
  stamp.font = `900 ${id ? 265 : 58}px sans-serif`;
  stamp.textAlign = 'center';
  const text = id || 'EXTRACT';
  const y = id ? 95 : 21;
  stamp.lineWidth = id ? 15 : 10;
  stamp.strokeText(text, 0, y, 290);
  stamp.fillStyle = pigment;
  stamp.fillText(text, 0, y, 290);
  stamp.globalCompositeOperation = 'destination-out';
  stamp.fillRect(-150, -4, 300, id ? 7 : 3);
  if (id) stamp.fillRect(-3, -115, 6, 230);
  for (let i = 0; i < 3500; i++)
    stamp.fillRect(rand() * 384 - 192, rand() * 384 - 192, 1 + rand() ** 3 * 7, 1 + rand() * 2);
  const r = (radius * 192) / 180;
  ctx.drawImage(stamp.canvas, x - r, z - r, r * 2, r * 2);
}

function ground(scene, map, t, rand, aniso, surfaces, mode) {
  const { width: w, depth: d, exit } = map;
  const paving = map.id === 'sunfall';
  const ctx = canvas(2048);
  ctx.scale(2048 / w, 2048 / d);
  ctx.fillStyle = paving ? '#d7c7ad' : '#95938e';
  ctx.fillRect(0, 0, w, d);
  const dx = paving ? 1.2 : 5,
    dz = paving ? 0.65 : 5;
  for (let z = 0; z < d; z += dz) {
    for (let x = rand() * -dx; x < w; x += dx) {
      ctx.fillStyle = `rgba(58,42,24,${rand() * 0.13})`;
      ctx.fillRect(x, z, dx, dz);
      ctx.lineWidth = 0.027;
      ctx.strokeStyle = paving ? '#4a301e50' : '#1214144a';
      ctx.strokeRect(x, z, dx, dz);
      ctx.lineWidth = 0.018;
      ctx.strokeStyle = '#fff6d544';
      ctx.strokeRect(x + 0.027, z + 0.027, dx - 0.054, dz - 0.054);
    }
  }
  if (paving) {
    // Inlaid border leads out of the fruit market into the fountain court.
    for (const x of [19.65, 25.85]) {
      for (let z = 24; z < 45.5; z += 0.3) {
        ctx.fillStyle = '#ac7553a8';
        ctx.fillRect(x, z, 0.29, 0.29);
        ctx.fillStyle = '#3a636577';
        ctx.fillRect(x + 0.064, z + 0.064, 0.16, 0.16);
      }
    }
  } else {
    for (const b of map.blocks) {
      if (b.kind !== 'freight') continue;
      // The lifting crew lines a container up with four painted corners.
      ctx.fillStyle = '#eab958bb';
      for (const u of [-1, 1])
        for (const v of [-1, 1]) {
          const x = b.x + u * (b.w / 2 + 0.36),
            z = b.z + v * (b.d / 2 + 0.36);
          ctx.fillRect(x, z, -u * 0.89, -v * 0.12);
          ctx.fillRect(x, z, -u * 0.12, -v * 0.89);
        }
    }
    for (let i = 0; i < 32; i++) {
      ctx.save();
      ctx.translate(rand() * w, rand() * d);
      ctx.rotate(rand() * 0.8 - 0.4);
      for (const x of [-0.76, 0.76])
        for (let k = 0; k < 6; k++) {
          ctx.fillStyle = `rgba(30,27,24,${rand() * 0.1})`;
          ctx.fillRect(x + k * 0.038, 0, 0.034, rand() * 3 + 5);
        }
      ctx.restore();
    }
    const port = map.id === 'port-ember';
    const crossing = port ? 42 : 38;
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = `rgba(247,222,167,${0.4 + rand() * 0.25})`;
      ctx.fillRect((port ? 18 : 15) + i * 1.1, crossing, 0.57, 1.8);
    }
    for (const x of port ? [21.7, 25.4] : [18.5, 24]) {
      ctx.fillStyle = '#f0cc82a6';
      ctx.fillRect(x, crossing + 2.3, 0.12, 47.75 - crossing);
      ctx.fillRect(x, crossing - 3, 0.12, 2.5);
    }
    for (let z = 6; z < d; z += 12) {
      for (const x of [2, w - 3]) {
        ctx.fillStyle = '#464848';
        ctx.fillRect(x, z, 1.2, 0.46);
        ctx.fillStyle = '#181919';
        for (let i = 0.04; i < 1.2; i += 0.08) ctx.fillRect(x + i, z + 0.05, 0.044, 0.36);
      }
    }
  }
  for (const { x, z, w, d } of map.ceilings) {
    ctx.fillStyle = paving ? '#b88c70' : '#777570';
    ctx.fillRect(x - w / 2, z - d / 2, w, d);
    const step = paving ? 0.44 : 0.75;
    ctx.lineWidth = 0.019;
    ctx.strokeStyle = '#211d1470';
    for (let a = 0; a < w; a += step)
      for (let b = 0; b < d; b += step)
        ctx.strokeRect(x - w / 2 + a, z - d / 2 + b, Math.min(step, w - a), Math.min(step, d - b));
  }
  // Bake contact darkness and dirt along the entire playable footprint.
  for (const b of map.blocks) {
    for (let i = 1; i < 15; i++) {
      const s = (0.07 * i * i) / 14;
      ctx.fillStyle = 'rgba(30,19,13,.062)';
      ctx.fillRect(b.x - b.w / 2 - s, b.z - b.d / 2 - s, b.w + 2 * s, b.d + 2 * s);
    }
    for (let i = 0; i < 75; i++) {
      const x = b.x + (rand() - 0.5) * (b.w + 1.6);
      const z = b.z + Math.sign(rand() - 0.5) * (b.d / 2 + rand() ** 2 * 0.88);
      ctx.fillStyle = i % 3 ? '#67432b91' : '#dec577ba';
      ctx.beginPath();
      ctx.ellipse(x, z, 0.019 + rand() * 0.06, 0.018, rand() * tau, 0, tau);
      ctx.fill();
    }
  }
  if (mode === 'defusal') {
    for (const site of map.sites) marking(ctx, site, SITE_RADIUS);
  } else marking(ctx, exit, EXIT_RADIUS);
  ctx.resetTransform();
  ctx.globalCompositeOperation = 'overlay';
  noise(ctx, 17, 0.18, rand);
  noise(ctx, 97, 0.1, rand);
  noise(ctx, 512, 0.11, rand);
  for (let i = 0; i < 110000; i++) {
    ctx.fillStyle = i % 2 ? '#18120f36' : '#fefce624';
    ctx.fillRect(rand() * 2048, rand() * 2048, rand() * 3, rand() * 2);
  }
  const pools = canvas(1024);
  pools.fillStyle = '#808080';
  pools.fillRect(0, 0, 1024, 1024);
  for (const [size, strength] of [
    [9, 0.46],
    [23, 0.43],
    [54, 0.22],
    [120, 0.12],
    [355, 0.06],
  ]) {
    noise(pools, size, strength, rand);
  }
  pools.scale(1024 / w, 1024 / d);
  pools.fillStyle = '#222';
  for (const room of map.ceilings) pools.fillRect(room.x - room.w / 2, room.z - room.d / 2, room.w, room.d);
  const mask = texture(pools, 1);
  mask.colorSpace = THREE.NoColorSpace;
  return wetGround(scene, map, paving ? surfaces.yard : surfaces.asphalt, texture(ctx, aniso), mask, t.wet);
}

// Static batches: transform primitives once, with per-vertex tint and metre-based
// UVs. Buildings, fittings and scenery share textures, even across paint colors.
function geometry(scene, rand, aniso, surfaces) {
  const cube = new THREE.BoxGeometry(),
    shapes = new Map(),
    batches = new Map(),
    instances = new Map();
  const up = new THREE.Vector3(0, 1, 0),
    p = new THREE.Vector3(),
    color = new THREE.Color();
  const atlas = canvas(1536, 3072);
  atlas.scale(0.75, 0.75);
  const decals = new Map();
  const columns = [0, 0, 0, 0];
  function batch(type) {
    if (!batches.has(type)) batches.set(type, { xyz: [], uv: [], rgb: [], index: [] });
    return batches.get(type);
  }
  function add(type, shape, tint, x, y, z, w, h, d, rotation, uvScale = [w, h, d]) {
    const { position, normal, uv } = shape.attributes;
    const { xyz, rgb, index, uv: coords } = batch(type);
    const offset = xyz.length / 3;
    const tile = type === 'steel' ? 1 : type === 'wood' ? 2 : 3;
    color.set(tint);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      const ao = h >= 1 && shape === cube ? 0.68 + (p.y + 0.5) * 0.32 : 1;
      p.set(p.x * w, p.y * h, p.z * d);
      if (rotation) p.applyQuaternion(rotation);
      xyz.push(x + p.x, y + p.y, z + p.z);
      rgb.push(color.r * ao, color.g * ao, color.b * ao);
      const u = shape === cube && normal.getX(i) ? uvScale[2] : uvScale[0];
      const v = Math.abs(normal.getY(i)) === 1 ? uvScale[2] : uvScale[1];
      coords.push((uv.getX(i) * u) / tile, (uv.getY(i) * v) / tile);
    }
    for (const j of shape.index.array) index.push(j + offset);
  }
  function box(x, y, z, w, h, d, tint, type = 'steel', q) {
    add(type, cube, tint, x, y, z, w, h, d, q);
  }
  function rod(a, b, r, tint, top = r, n = 8, type = 'steel') {
    const dir = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
    const key = `${n}/${top / r}`;
    if (!shapes.has(key)) shapes.set(key, new THREE.CylinderGeometry(top / r, 1, 1, n));
    add(
      type,
      shapes.get(key),
      tint,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      dir.length(),
      r,
      q,
      [tau * r, dir.length(), r * 2],
    );
  }
  function quad(a, b, c, d, tint, type = 'leaf', uv = [0, 0, 1, 1]) {
    const batchData = batch(type);
    const i = batchData.xyz.length / 3;
    batchData.xyz.push(...a, ...b, ...c, ...d);
    color.set(tint);
    for (let n = 0; n < 4; n++) batchData.rgb.push(color.r, color.g, color.b);
    const [u, v, s, t] = uv;
    batchData.uv.push(u, v, s, v, s, t, u, t);
    batchData.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  // Enamel signs, brick faces, timetables and menus share one cutout atlas.
  // Pack taller pieces in the shortest column without adding new materials.
  function stamp(points, key, rows, paint) {
    if (!decals.has(key)) {
      const col = columns.indexOf(Math.min(...columns));
      const x = col * 512,
        y = columns[col],
        height = 128 * rows;
      columns[col] += height;
      if (columns[col] > 4096) throw new Error(`Site decal atlas full: ${key}`);
      atlas.save();
      atlas.translate(x, y);
      atlas.beginPath();
      atlas.rect(0, 0, 512, height);
      atlas.clip();
      paint(atlas);
      atlas.restore();
      decals.set(key, [(x + 4) / 2048, 1 - (y + height - 4) / 4096, (x + 508) / 2048, 1 - (y + 4) / 4096]);
    }
    quad(...points, 0xffffff, 'label', decals.get(key));
  }
  function sign(points, text, bg, fg) {
    stamp(points, `${bg}/${fg}/${text}`, 1, (ctx) => {
      if (bg) {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 512, 128);
        ctx.strokeStyle = fg;
        ctx.lineWidth = 3;
        ctx.strokeRect(12, 12, 488, 104);
      }
      ctx.fillStyle = fg;
      ctx.font = bg ? 'bold 85px sans-serif' : '900 112px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(text, 256, bg ? 94 : 104, 456);
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 320; i++) ctx.fillRect(rand() * 512, rand() * 128, 1 + rand() * 5, 1.6);
    });
  }
  function instance(type, shape, tint, x, y, z, w, h, d, rotation) {
    const key = `${type}/${shape}`;
    if (!instances.has(key)) instances.set(key, { type, shape, entries: [] });
    const transform = new THREE.Matrix4().makeScale(w, h, d);
    if (rotation) transform.premultiply(new THREE.Matrix4().makeRotationFromQuaternion(rotation));
    instances.get(key).entries.push([transform.setPosition(x, y, z), tint]);
  }
  function addBatch(type, mesh) {
    mesh.name = `Site / ${type}`;
    // Let nearer facades fill depth first. The far district, cutout forest
    // and sky can then skip shading most of their hidden pixels.
    if (type === 'distant') mesh.renderOrder = 5;
    if (type === 'pine') mesh.renderOrder = 6;
    if (type === 'sheet' || type === 'stucco') mesh.renderOrder = -1;
    mesh.receiveShadow = !['light', 'distant', 'pine'].includes(type);
    mesh.castShadow = mesh.receiveShadow && !['label', 'pine', 'glass'].includes(type);
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }
  function finish() {
    const decals = texture(atlas, aniso);
    const primitives = {
      box: () => new THREE.BoxGeometry(),
      cone: () => new THREE.ConeGeometry(0.5, 1, 7),
      cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
      sphere: () => new THREE.SphereGeometry(0.5, 7, 4),
      plane: () => new THREE.PlaneGeometry(),
      frond: palmFrond,
      shrub: () => rosette(false),
      flower: () => rosette(true),
    };
    // Upload each primitive once, even when several finishes use it.
    const geometryByShape = new Map();
    const materialByType = new Map();
    for (const { type, shape, entries } of instances.values()) {
      if (!geometryByShape.has(shape)) geometryByShape.set(shape, primitives[shape]());
      if (!materialByType.has(type)) materialByType.set(type, siteMaterial(type, surfaces, decals, true));
      const mesh = new THREE.InstancedMesh(
        geometryByShape.get(shape),
        materialByType.get(type),
        entries.length,
      );
      entries.forEach(([matrix, tint], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color.set(tint));
      });
      addBatch(type, mesh);
    }
    for (const [type, { xyz, rgb, index, uv }] of batches) {
      const geo = new THREE.BufferGeometry();
      for (const [name, data, stride] of [
        ['position', xyz, 3],
        ['color', rgb, 3],
        ['uv', uv, 2],
      ])
        geo.setAttribute(name, new THREE.Float32BufferAttribute(data, stride));
      geo.setIndex(index);
      geo.computeVertexNormals();
      addBatch(type, new THREE.Mesh(geo, siteMaterial(type, surfaces, decals, false)));
    }
    cube.dispose();
    for (const shape of shapes.values()) shape.dispose();
  }
  return { box, rod, quad, sign, stamp, instance, finish, rand };
}

function cover(g, b) {
  const { x, z, w, d, h, kind } = b;
  if (kind === 'crate') {
    for (let y = 0; y < h; y += 1.42) {
      g.box(x, y + 0.71, z, w, 1.38, d, 0x996438, 'wood');
      facades(g, b, ({ length: l, part, p }) => {
        for (let k = -3; k <= 3; k++)
          part(k * 0.25, y + 0.71, 0.008, 0.24, 1.23, 0.02, g.rand() < 0.5 ? 0xbe9158 : 0xcda163, 'wood');
        for (const k of [-1, 1]) {
          part(0, y + 0.71 + k * 0.6, 0.04, l, 0.16, 0.07, 0xd2a975, 'wood');
          part(k * 0.68, y + 0.71, 0.05, 0.08, 1.38, 0.08, steel);
          for (const dy of [0.15, 1.22])
            g.rod(p(k * 0.68, y + dy, 0.09), p(k * 0.68, y + dy, 0.105), 0.022, trim);
        }
        g.rod(p(-0.55, y + 0.2, 0.04), p(0.55, y + 1.22, 0.04), 0.07, 0xd2a36c, 0.07, 4, 'wood');
        part(0.32, y + 0.54, 0.08, 0.29, 0.21, 0.02, 0xf9f0d8);
        for (let k = 0; k < 5; k++) part(0.22 + k * 0.04, y + 0.54, 0.095, 0.023, 0.075, 0.015, ink);
      });
    }
  } else {
    // Sloping precast shoulders, lifting slots and painted warning chevrons.
    g.box(x, h / 2, z, w, h, d * 0.62, 0xc7c4b8, 'stone');
    g.box(x, 0.11, z, w, 0.22, d, 0x898b86, 'concrete');
    facades(g, b, ({ length: l, part, p, nz }) => {
      if (!nz) {
        for (const sign of [-1, 1])
          g.quad(
            p(l * 0.31 * sign, 0.22),
            p(l * 0.5 * sign, 0.22),
            p(l * 0.31 * sign, 0.62),
            p(l * 0.31 * sign, 0.62),
            trim,
            'stone',
          );
        return;
      }
      const end = l / 2;
      g.quad(p(-end, 0.22), p(end, 0.22), p(end, 0.62, -0.19), p(-end, 0.62, -0.19), 0xb1aca2, 'stone', [
        0,
        0,
        l / 2,
        0.25,
      ]);
      part(0, h - 0.23, -0.185, l, 0.29, 0.012, ink);
      for (let k = -end + 0.04; k < end - 0.41; k += 0.56)
        g.quad(
          p(k, h - 0.37, -0.176),
          p(k + 0.23, h - 0.37, -0.176),
          p(k + 0.39, h - 0.09, -0.176),
          p(k + 0.16, h - 0.09, -0.176),
          yellow,
          'steel',
        );
      for (const side of [-1, 1]) {
        part(side * l * 0.27, 0.094, 0.003, 0.34, 0.19, 0.01, ink);
        part(side * (end - 0.14), h - 0.057, -0.18, 0.16, 0.052, 0.02, 0xffad48, 'light');
      }
    });
  }
}

function freight(g, b) {
  const { x, z, w, d, h } = b;
  const tones = [0xa44228, 0xb04824, 0x275961, 0xc6843b, 0x345980, 0xbab8a6];
  const fleet = ['TIDE LINE', 'MERIDIAN', 'NORD CARGO', 'DELTA', 'ARCTIC', 'Westport'];
  for (let y = 0; y < h - 0.1; y += 2.6) {
    const company = Math.floor(g.rand() * tones.length);
    const paint = tones[company];
    const stencil = company === 5 ? '#203847' : '#e3dcca';
    const serial = `XU ${Math.round(50130 + x * 71 + z * 13 + y * 9)}`;
    g.box(x, y + 1.3, z, w, 2.57, d, paint, 'sheet');
    facades(g, b, ({ length: l, part, p, label }) => {
      for (const k of [-1, 1]) {
        part(0, y + 1.3 + k * 1.2, 0.01, l, 0.14, 0.11, paint);
        part(k * (l / 2 - 0.08), y + 1.3, 0.025, 0.15, 2.56, 0.11, paint);
        for (const j of [-1, 1]) part(k * (l / 2 - 0.08), y + 1.3 + j * 1.18, 0.09, 0.09, 0.105, 0.015, ink);
      }
      if (l > 3) {
        label(-l * 0.16, y + 1.52, 0.012, 3.8, fleet[company], null, stencil);
        label(l / 2 - 1, y + 2, 0.014, 1.35, serial, null, stencil);
        label(l / 2 - 1.3, y + 1.74, 0.014, 0.75, 'NORTH', null, stencil);
        // Hazard diamonds, vent slots and edge reflectors give each end a
        // recognisable profile, even looking obliquely down a container row.
        const u = l / 2 - 0.8;
        const diamond = (r, v, tint) =>
          g.quad(
            p(u - r, y + 0.82, v),
            p(u, y + 0.82 - r, v),
            p(u + r, y + 0.82, v),
            p(u, y + 0.82 + r, v),
            tint,
            'steel',
          );
        diamond(0.29, 0.012, 0xe9f0ec);
        diamond(0.235, 0.018, company % 2 ? 0xf86821 : 0x194b76);
        for (const side of [-1, 1]) {
          const vent = side * (l / 2 - 0.36);
          part(vent, y + 2.26, 0.026, 0.29, 0.16, 0.05, paint);
          for (const j of [-1, 0, 1]) part(vent, y + 2.26 + j * 0.045, 0.054, 0.21, 0.022, 0.011, ink);
          part(side * (l / 2 - 0.53), y + 0.098, 0.077, 0.42, 0.041, 0.021, 0xffcb76);
        }
      } else {
        part(0, y + 1.3, 0.012, 0.065, 2.38, 0.04, ink);
        for (const u of [-0.91, -0.28, 0.28, 0.91]) {
          part(u, y + 1.3, 0.068, 0.05, 2.42, 0.08, trim);
          for (const k of [0.32, 1.75, 2.25]) part(u, y + k, 0.11, 0.14, 0.09, 0.08, steel);
          part(u + 0.1, y + 0.81, 0.125, 0.28, 0.04, 0.04, trim);
        }
        part(0.59, y + 1.88, 0.024, 0.4, 0.31, 0.04, yellow);
        label(-0.59, y + 1.98, 0.028, 0.57, serial, null, stencil);
        for (let k = 0; k < 3; k++)
          part(-0.59, y + 1.81 - k * 0.06, 0.027, 0.41 - k * 0.061, 0.024, 0.04, 0xf4efdb);
      }
    });
  }
}

function plant(g, b, port) {
  const { x, z, w, d, h } = b;
  const accent = port ? 0x9c3720 : 0xe47726;
  const paint = g.rand() < 0.45 ? 0x597679 : 0x839196;
  g.box(x, h / 2, z, w, h, d, paint, 'sheet');
  g.box(x, 1.05, z, w + 0.06, 2.1, d + 0.06, 0xb8b5ad, 'concrete');
  g.box(x, h, z, w + 0.45, 0.23, d + 0.45, steel);
  g.box(x, h - 0.35, z, w + 0.1, 0.45, d + 0.1, accent);
  g.box(x - 1, h + 0.51, z, 2.4, 1.1, 2.5, trim, 'sheet');
  for (const k of [-1, 1]) {
    g.rod([x + 1, h, z + k], [x + 1, h + 2.4, z + k], 0.36, steel);
    g.rod([x + 1, h + 2.28, z + k], [x + 1, h + 2.51, z + k], 0.47, trim);
  }
  facades(g, b, ({ length: l, part, p, label, nz }) => {
    const len = nz ? 3.5 : 1.36;
    const center = -l * 0.18;
    part(center, 1.62, 0.05, len + 0.25, 3.24, 0.12, ink);
    part(center, 1.54, 0.12, len, 3.08, 0.06, nz ? 0x616e72 : accent);
    if (nz) {
      for (let i = 1; i <= 16; i++) part(center, i * 0.18, 0.158, len, 0.028, 0.02, steel);
    } else {
      part(center, 2.13, 0.16, 0.86, 0.79, 0.04, ink);
      part(center + 0.42, 1.17, 0.18, 0.36, 0.06, 0.1, trim);
    }
    part(center, 3.45, 0.21, len + 0.32, 0.14, 0.65, steel);
    part(center, 3.33, 0.18, 1.1, 0.09, 0.25, 0xffedbe, 'light');
    const panel = Math.min(2.6, l * 0.38);
    part(l * 0.29, 2.63, 0.055, panel + 0.09, panel / 4 + 0.1, 0.1, ink);
    label(l * 0.29, 2.63, 0.11, panel, b.name, port ? '#792f1e' : '#21463d', '#f3ebce');
    // Fluted utility cabinet, shielded service conduits and status lights.
    const service = l * 0.3;
    part(service, 1.14, 0.08, 0.84, 1.16, 0.16, 0x97a1a1);
    part(service, 1.16, 0.17, 0.74, 1.02, 0.035, 0x617077);
    for (let i = 0; i < 6; i++) part(service, 0.79 + 0.045 * i, 0.196, 0.54, 0.021, 0.025, ink);
    for (const offset of [-0.19, -0.12, 0.25]) {
      g.rod(p(service + offset, 0.04, 0.08), p(service + offset, 0.6, 0.08), 0.028, steel);
    }
    part(service - 0.13, 1.46, 0.2, 0.22, 0.047, 0.02, 0xc69b54);
    for (let i = -l / 2 + 0.79; i < l / 2 - 0.6; i += 1.05) {
      part(i, h - 1.22, 0.045, 1.06, 1.04, 0.08, ink);
      const lit = g.rand() < 0.13;
      part(i, h - 1.22, 0.092, 0.945, 0.87, 0.045, lit ? 0xffd591 : 0x385362, lit ? 'light' : 'glass');
      part(i, h - 1.11, 0.127, 0.96, 0.048, 0.045, steel);
    }
    for (const k of [-1, 1]) {
      const u = k * (l / 2 - 0.2);
      g.rod(p(u, 0, 0.085), p(u, h, 0.085), 0.092, steel);
      for (let j = 0; j < h; j += 1.75) part(u, j, 0.09, 0.23, 0.105, 0.23, trim);
    }
  });
}

// One bowed frond, reused at different inclinations throughout the promenade.
function palmFrond() {
  const geometry = new THREE.BufferGeometry();
  const positions = [],
    uvs = [],
    indices = [];
  const point = (t, width = 0) => [
    t,
    0.26 * Math.sin(t * Math.PI) - 0.17 * t - Math.abs(width) * 0.72,
    width,
  ];
  for (const side of [-1, 1]) {
    for (let j = 0; j < 22; j++) {
      const t = j / 24;
      const w = side * (0.009 + 0.098 * Math.sin(Math.PI * t) ** 0.74) * (0.9 + 0.1 * Math.sin(j * 13.1));
      const i = positions.length / 3;
      positions.push(...point(t), ...point(t + 0.048), ...point(t + 0.13, w * 0.94), ...point(t + 0.091, w));
      uvs.push(0, 0, 0.98, 0, 1, 1, 0, 1);
      indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function palm(g, x, y, z, h) {
  const cx = x + g.rand() - 0.5;
  g.rod([x, y, z], [cx, y + h, z], 0.24, 0x986e50, 0.13, 9, 'wood');
  for (let j = 0; j < 34; j++) {
    const t = j / 34;
    const r = 0.51 - t * 0.218;
    g.instance('wood', 'cylinder', j % 3 ? 0x7e6047 : 0xab926a, x + (cx - x) * t, y + t * h, z, r, 0.05, r);
  }
  const crown = y + h;
  for (let i = 0; i < 21; i++) {
    const rotation = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0.09, i * 2.4, i * 0.066 - 0.43, 'YZX'),
    );
    const reach = 2.1 + g.rand() * 1.25;
    const tint = [0x629538, 0x839e37, 0x50782b, 0xb9b84a][i % 4];
    g.instance('leaf', 'frond', tint, cx, crown, z, reach, reach, reach * 1.3, rotation);
  }
}

function villa(g, b, num) {
  const { x, z, w, d, h } = b;
  const shutter = [0x36675e, 0x54726f, 0x53677a, 0x37637a, 0x9c4e39][num % 5];
  const storefronts = ['FARO', 'SOL MAR', 'CAFÉ', 'VISTA', 'MAREA', 'PLAZA', 'AZUL', 'PANADERÍA'];
  g.box(x, h / 2, z, w, h, d, [0xfff4d8, 0xf4dfbe, 0xffce83][num % 3], 'stucco');
  g.box(x, 0.32, z, w + 0.085, 0.64, d + 0.085, shutter, 'stucco');
  g.box(x, h, z, w + 0.42, 0.2, d + 0.42, 0xfff4df, 'stucco');
  const a = x - w / 2 - 0.25,
    c = x + w / 2 + 0.25;
  for (const s of [-1, 1]) {
    const e = z + s * (d / 2 + 0.25);
    g.quad([a, h + 0.15, e], [c, h + 0.15, e], [c, h + 1, z], [a, h + 1, z], 0xc46938, 'stucco', [
      0,
      0,
      w / 3,
      d / 6,
    ]);
    g.quad([a, h + 0.1, e], [a, h + 0.1, z], [a, h + 1, z], [a, h + 0.1, e], 0xffecd1, 'stucco');
    g.quad([c, h + 0.1, e], [c, h + 0.1, z], [c, h + 1, z], [c, h + 0.1, e], 0xffecd1, 'stucco');
    for (let u = a; u < c; u += 0.24)
      g.rod([u, h + 0.14, e], [u, h + 1, z], 0.074, 0xda753f, 0.074, 5, 'stucco');
  }
  g.rod([a, h + 1, z], [c, h + 1, z], 0.15, 0xba512a, 0.15, 8, 'stucco');
  facades(g, b, ({ length: l, part, p, label, nz }) => {
    part(0, 1.47, 0.045, 1.86, 2.95, 0.09, 0xfff6db, 'stucco');
    part(0, 1.4, 0.099, 1.54, 2.8, 0.04, shutter, 'wood');
    for (const u of [-0.36, 0.36]) {
      part(u, 0.58, 0.13, 0.56, 0.7, 0.05, 0x175164);
      part(u, 1.89, 0.13, 0.56, 1.36, 0.05, ink, 'glass');
      for (const yy of [1.65, 2.13]) part(u, yy, 0.165, 0.59, 0.042, 0.04, trim);
    }
    if (nz) {
      label(0, 3.57, 0.12, 2.35, storefronts[num % storefronts.length], '#243c37', '#ffefcd');
      for (let i = -5; i <= 5; i++) {
        const tint = i % 2 ? 0xf9edd8 : shutter;
        g.quad(
          p(i * 0.28 - 0.14, 3.18),
          p(i * 0.28 + 0.14, 3.18),
          p(i * 0.28 + 0.14, 2.88, 1),
          p(i * 0.28 - 0.14, 2.88, 1),
          tint,
          'stucco',
        );
        part(i * 0.28, 2.78, 1, 0.28, 0.21, 0.04, tint, 'stucco');
      }
    }
    for (const k of [-1, 1]) {
      const u = k * 1.23;
      part(u, 2.16, 0.12, 0.22, 0.42, 0.2, steel);
      part(u, 2.16, 0.19, 0.18, 0.31, 0.13, 0xffdb91, 'light');
      const edge = k * (l / 2 - 0.13);
      g.rod(p(edge, 0, 0.055), p(edge, h, 0.055), 0.047, 0x777363);
      for (let j = 0.38; j < h; j += 1.49) part(edge, j, 0.06, 0.14, 0.073, 0.13, ink);
    }
    if (l > 6) label(-1.31, 1.53, 0.035, 0.61, `N° ${num + 10}`, '#194961', '#f2ecd4');
    function windowAt(u, y) {
      part(u, y, 0.04, 1.38, 1.7, 0.1, 0xfffaeb, 'stucco');
      part(u, y, 0.11, 1.15, 1.48, 0.055, 0x284654, 'glass');
      // Partly drawn linen blinds break up the rows of dark, identical panes.
      const drop = 0.22 + 0.39 * Math.sin(num * 3.7 + u * 5.8 + y + nz);
      if (drop > 0.06) {
        part(u, y + 0.73 - drop / 2, 0.14, 1.1, drop, 0.006, 0xd3bc95, 'stucco');
        part(u, y + 0.73 - drop, 0.14, 1.1, 0.03, 0.012, 0x886950, 'wood');
      }
      part(u, y, 0.145, 0.063, 1.5, 0.03, 0xf4e8d9, 'wood');
      part(u, y + 0.28, 0.145, 1.17, 0.048, 0.031, 0xf4e8d9, 'wood');
      part(u, y - 0.87, 0.1, 1.67, 0.14, 0.32, 0xf9e6cb, 'stucco');
      part(u, y + 0.89, 0.09, 1.67, 0.12, 0.27, 0xe6d6bd, 'stucco');
      for (const k of [-1, 1]) {
        part(u + k * 0.9, y, 0.071, 0.49, 1.55, 0.12, shutter, 'wood');
        for (let i = -3; i <= 3; i++) part(u + k * 0.9, y + i * 0.19, 0.14, 0.38, 0.025, 0.022, 0x183e49);
      }
    }
    if (l > 7) for (const k of [-1, 1]) windowAt(k * l * 0.32, 1.89);
    if (h > 6) {
      const count = Math.floor(l / 2.8);
      for (let j = 0; j < count; j++) windowAt(l * ((j + 0.5) / count - 0.5), 5.04);
      if (nz) {
        part(0, 4.04, 0.45, l * 0.7, 0.18, 0.98, 0xfff5db, 'stucco');
        part(0, 4.92, 0.92, l * 0.7, 0.062, 0.062, ink);
        for (let u = -l * 0.35; u <= l * 0.35; u += 0.21) part(u, 4.5, 0.92, 0.032, 0.83, 0.032, ink);
        if (num % 3 !== 1) {
          // Beach towels hang over the shaded side of a few balcony rails.
          const u = (num === 3 ? -nz : nz) * 0.15 * l;
          const tint = num % 2 ? 0xbd5747 : 0x307e8d;
          part(u, 4.95, 0.92, 0.85, 0.05, 0.15, tint, 'stucco');
          part(u, 4.55, 0.985, 0.85, 0.82, 0.024, tint, 'stucco');
          for (const y of [4.23, 4.31, 4.85]) part(u, y, 1, 0.85, 0.044, 0.012, 0xfbdeab, 'stucco');
        }
      }
    }
  });
}

// A creased midrib and a pair of curved wings per blade. Give the shorter
// outer leaves a wider spread and spiral in toward the upright crown.
function rosette(flower) {
  const geometry = new THREE.BufferGeometry();
  const positions = [],
    uvs = [],
    indices = [];
  const blades = flower ? 7 : 17;
  for (let j = 0; j < blades; j++) {
    const t = j / blades,
      angle = flower ? t * tau : 2.4 * j;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const reach = flower ? 0.5 : 0.51 - 0.34 * t;
    const rise = flower ? 0.47 + 0.08 * Math.sin(j * 4) : 0.24 + t * 0.78;
    const width = flower ? 0.192 : 0.105;
    const point = (r, y, w) => [reach * r * c - width * w * s, y, reach * r * s + width * w * c];
    const middle = rise * 0.66 + (flower ? -0.03 : 0.21);
    const i = positions.length / 3;
    positions.push(
      0,
      0,
      0,
      ...point(0.61, middle, -1),
      ...point(0.63, middle + 0.048, 0),
      ...point(0.61, middle, 1),
      ...point(1, rise, 0.2),
    );
    uvs.push(0.5, 0, 0, 0.58, 0.5, 0.6, 1, 0.58, 0.5, 1);
    indices.push(i, i + 1, i + 2, i + 1, i + 4, i + 2, i, i + 2, i + 3, i + 2, i + 4, i + 3);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function garden(g, { x, z, w, d, h }) {
  g.box(x, h / 2, z, w, h, d, 0xf0dbb2, 'stucco');
  g.box(x, h - 0.17, z, w + 0.02, 0.12, d + 0.02, 0x266986, 'stone');
  g.box(x, h, z, w + 0.15, 0.12, d + 0.15, 0xfff7d0, 'stone');
  g.box(x, h + 0.07, z, w - 0.32, 0.09, d - 0.32, 0x514333, 'stone');
  if (w >= 2 && d >= 2) palm(g, x, h, z, 4 + g.rand() * 3);
  for (let i = 0; i < w * d * 4; i++) {
    const u = x + (g.rand() - 0.5) * (w - 0.6),
      v = z + (g.rand() - 0.5) * (d - 0.6);
    const height = h + 0.25 + g.rand() * 0.24;
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, i * 1.48, 0.06));
    const green = [0x63962c, 0x548248, 0x91aa46, 0x76b83f][i % 4];
    g.instance('leaf', 'shrub', green, u, h + 0.06, v, 0.73, height - h - 0.04, 0.72, tilt);
    if (i % 2) {
      tilt.setFromEuler(new THREE.Euler(0.66, i * 2.4, 0.41));
      g.instance(
        'leaf',
        'flower',
        i % 3 ? 0xff5381 : 0xe71d4c,
        u + 0.05,
        height - 0.056,
        v,
        0.186,
        0.166,
        0.186,
        tilt,
      );
    }
  }
}

// Set a tiled basin into the central square without raising the original
// sightline. Four small streams arc back into the reflective water.
function fountain(g, b) {
  const { x, z, w, d, h } = b;
  g.box(x, h / 2 - 0.1, z, w, h - 0.2, d, 0xd6b792, 'stone');
  g.box(x, h - 0.16, z, w - 0.3, 0.12, d - 0.3, 0x40777a, 'glass');
  facades(g, b, ({ part, p, length }) => {
    part(0, h - 0.1, -0.14, length, 0.2, 0.28, 0xf2d7b5, 'stone');
    part(0, 0.46, 0.012, length, 0.35, 0.028, 0x345f6f, 'stucco');
    for (let u = -length / 2 + 0.15; u < length / 2; u += 0.31) {
      g.quad(
        p(u, 0.33, 0.032),
        p(u + 0.135, 0.46, 0.032),
        p(u, 0.59, 0.032),
        p(u - 0.135, 0.46, 0.032),
        0xffe5ba,
        'stucco',
      );
    }
    const jet = (t) => p(0, h - 0.03 + Math.sin(t * Math.PI) * 0.45 - t * 0.08, -0.2 - t * 1.25);
    for (let i = 0; i < 12; i++) g.rod(jet(i / 12), jet((i + 1) / 12), 0.021, 0xbddfe6, 0.02, 5, 'glass');
    for (let i = -4; i <= 4; i++)
      g.instance(
        'glass',
        'sphere',
        0xbce2e2,
        ...p(i * 0.036, 0.91 + g.rand() * 0.06, -1.46 + g.rand() * 0.14),
        0.055,
        0.07,
        0.05,
      );
  });
}

function perimeter(g, { width: w, depth: d, id }) {
  const coast = id === 'sunfall',
    pine = id === 'blackridge';
  const edge = { x: w / 2, z: d / 2, w, d };
  g.box(w / 2, -1, d / 2, 230, 0.5, 230, pine ? 0x40553d : 0x237995, 'distant');
  facades(g, edge, ({ length: l, part, p, nz }) => {
    const high = pine || nz;
    const h = high ? (coast ? 2.3 : 2.7) : 1.05;
    part(0, h / 2, 0.28, l + 0.55, h, 0.56, coast ? 0xffedce : 0x8d9292, coast ? 'stucco' : 'concrete');
    part(0, h, 0.28, l + 0.62, 0.14, 0.72, coast ? 0xc36b48 : steel);
    for (let u = -l / 2; u < l / 2; u += 4) {
      part(u, h / 2, 0.26, 0.33, h + 0.38, 0.71, coast ? 0xfff9e5 : 0x626b70);
      if (coast) {
        if (g.rand() > 0.5) palm(g, ...p(u, 0, 3), 6 + g.rand() * 4);
      } else {
        part(u, h + 0.5, 0.32, 0.09, 1, 0.09, steel);
        if (u % 3 === 0) {
          part(u, 3.8, 0.6, 0.13, 7.6, 0.13, steel);
          part(u, 7.6, 0.05, 0.11, 0.15, 1.3, steel);
          part(u, 7.5, -0.4, 0.84, 0.19, 0.54, steel);
          part(u, 7.39, -0.4, 0.73, 0.06, 0.48, 0xfff6c9, 'light');
        }
      }
    }
    if (!coast) for (const y of [0.54, 0.95]) part(0, h + y, 0.32, l, 0.047, 0.047, steel);
    if (pine) {
      for (let j = 0; j < 54; j++) {
        const [x, , z] = p((g.rand() - 0.5) * (l + 30), 0, 2 + g.rand() * 19);
        const h = 7 + g.rand() * 12;
        const angle = g.rand() * tau;
        // Keep the north spillway clear after sampling, so later scenery keeps its seed sequence.
        if (x >= 0 && x <= w && z < 0 && z > -14) continue;
        for (const a of [angle, angle + Math.PI / 2]) {
          const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
          g.instance(
            'pine',
            'plane',
            j % 3 ? 0xffffff : 0xb8d5bb,
            x,
            (h - 1) / 2,
            z,
            h * 0.48,
            h + 1,
            1,
            rotation,
          );
        }
      }
    } else if (nz) {
      for (let i = 0; i < 8; i++) {
        const u = i * 7 - 21,
          h = 3 + g.rand() * 7;
        part(u, h / 2, 12, 7, h, 7, coast ? 0xffdeb0 : 0x4c636b, 'distant');
        part(u, h, 12, 7.3, 0.44, 7.3, coast ? 0xbf6240 : steel, 'distant');
        for (const k of [-2, 0, 2]) part(u + k, h - 1.5, 8.49, 1, 1.5, 0.05, ink, 'distant');
      }
    }
  });
  if (pine || coast) {
    // Layered, irregular ridgelines, each with a continuous silhouette.
    for (const radius of [68, 53]) {
      const ridge = [];
      for (let i = 0; i < 320; i++) {
        const a = (i * tau) / 320;
        const crest =
          22 + Math.sin(5 * a + radius) * 8 + Math.sin(17 * a) * 3 + Math.sin(38 * a) + g.rand() * 1.7;
        ridge.push([
          w / 2 + Math.sin(a) * radius,
          (crest * (pine ? 1 : 0.24) * radius) / 68,
          d / 2 + Math.cos(a) * radius,
        ]);
      }
      ridge.forEach((p, i) => {
        const q = ridge[(i + 1) % ridge.length];
        const base = ([x, , z]) => [x * 0.88 + w * 0.06, -1, z * 0.88 + d * 0.06];
        g.quad(base(p), base(q), q, p, pine ? 0x354b53 : 0x647573, 'distant');
      });
    }
  }
}

function hydro(g) {
  const pipe = 0xcf6227;
  // Riveted plinth, intake drum and two suspended penstocks.
  g.box(24, 2.125, 28, 6, 4.25, 6, 0x809195, 'sheet');
  g.rod([24, 4, 28], [24, 8, 28], 2.78, 0xaab5b1, 2.78, 32);
  for (const y of [4.27, 5.9, 6.65, 7.96]) g.rod([24, y, 28], [24, y + 0.14, 28], 2.88, pipe, 2.88, 32);
  for (let j = 0; j < 20; j++) {
    const x = 24 + Math.cos((j * tau) / 20) * 2.77,
      z = 28 + Math.sin((j * tau) / 20) * 2.77;
    g.rod([x, 8, z], [x, 9, z], 0.036, steel);
    g.rod(
      [x, 9, z],
      [24 + Math.cos(((j + 1) * tau) / 20) * 2.77, 9, 28 + Math.sin(((j + 1) * tau) / 20) * 2.77],
      0.044,
      yellow,
    );
  }
  g.sign(
    [
      [21.9, 1.77, 31.02],
      [26.1, 1.77, 31.02],
      [26.1, 2.82, 31.02],
      [21.9, 2.82, 31.02],
    ],
    'INTAKE  02',
    '#182228',
    '#f5dbac',
  );
  for (const z of [28, 29.2]) {
    g.rod([-1, 5, z], [24, 5, z], 0.47, pipe, 0.47, 16);
    for (let x = 0; x < 22; x += 2.1) g.rod([x, 5, z], [x + 0.12, 5, z], 0.55, steel, 0.55, 16);
  }
  for (const z of [4, 35]) {
    const x = z === 4 ? 31 : 1;
    for (const k of [-1, 1]) {
      g.rod([x + k * 3, 0, z], [x + k * 0.34, 19, z], 0.135, steel);
      g.rod([x - 4, 17 + k * 1.6, z], [x + 4, 17 + k * 1.6, z], 0.14, steel);
      for (let j = 0; j < 8; j++) {
        g.rod([x + k * (3 - 0.3 * j), j * 2.3, z], [x - k * (2.7 - 0.3 * j), j * 2.3 + 2.3, z], 0.08, steel);
      }
    }
  }
  for (const k of [-3, 3]) {
    function cable(t) {
      return [31 - 30 * t + k, 18.6 - 2.2 * Math.sin(Math.PI * t), 4 + 31 * t];
    }
    for (let i = 0; i < 16; i++) g.rod(cable(i / 16), cable((i + 1) / 16), 0.035, ink);
  }
}

function crane(g, x, z, s) {
  const red = 0xcb4b24;
  const p = (a, y, b = 0) => [x + a * s, y, z + b];
  for (const k of [-1, 1]) {
    for (const a of [-4, 4]) {
      g.rod(p(a, 0, k * 4), p(0, 16, k), 0.52, red, 0.41, 6);
      g.rod(p(a, 0, k * 4), p(-a, 8, k * 2.5), 0.16, red);
    }
    for (const y of [15, 17]) g.rod(p(-9, y, k), p(27, y, k), 0.31, red);
    for (let i = -9; i < 27; i += 2)
      g.rod(
        p(i, 16 + Math.sin((Math.PI * i) / 2), k),
        p(i + 2, 16 - Math.sin((Math.PI * i) / 2), k),
        0.14,
        red,
      );
    g.rod(p(-1, 15, k), p(-1, 24, k), 0.45, red);
    for (const a of [-9, 14, 26]) g.rod(p(-1, 24, k), p(a, 17, k), 0.073, ink);
    g.rod(p(18, 15, k), p(18, 9, k), 0.051, ink);
  }
  g.box(...p(18, 9), 1, 0.66, 3, yellow);
  g.box(...p(-5, 17.3), 6.5, 3.3, 4, 0xe6d8b4, 'sheet');
  g.box(...p(4, 14), 2, 2, 2.5, 0xffc568);
  g.box(...p(4, 14.23), 2.1, 1, 2.6, ink);
}

export async function buildWorld(scene, map, renderer, hands, hdr, mode = 'rescue') {
  const rand = random(23047);
  const t = skies[map.id];
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const surfaces = await loadSurfaces(map, t.clouds, aniso);
  const lights = lightSite(renderer, scene, hands, map, surfaces.panorama, hdr);
  const resizeWater = ground(scene, map, t, rand, aniso, surfaces, mode);
  const g = geometry(scene, rand, aniso, surfaces);
  const port = map.id === 'port-ember';
  let villaNumber = 0;
  for (const b of map.blocks) {
    switch (b.kind) {
      case 'plant':
        plant(g, b, port);
        break;
      case 'villa':
        villa(g, b, ++villaNumber);
        break;
      case 'freight':
        freight(g, b);
        break;
      case 'garden':
        garden(g, b);
        break;
      case 'fountain':
        fountain(g, b);
        break;
      case 'wall':
      case 'counter':
        break; // shop() below builds the whole corner from these footprints
      case 'tank':
        hydro(g);
        break;
      default:
        cover(g, b);
    }
  }
  shop(g, map);
  const room = map.ceilings[0];
  const overhead = new THREE.PointLight(0xffe7c0, 7.5, 4.5);
  overhead.position.set(room.x, room.y - 0.32, room.z);
  scene.add(overhead);
  perimeter(g, map);
  if (port) {
    crane(g, 53, 14, -1);
    crane(g, -6, 22, 1);
    crane(g, 53, 49, -1);
  }
  dressSite(map, g);
  g.finish();
  return { lights, resizeWater };
}
