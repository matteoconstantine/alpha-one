import * as T from 'three';

const indoors = (map, x, z) =>
  map.ceilings?.some((r) => Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2);

function rain(map) {
  const count = 1400;
  const positions = new Float32Array(count * 6);
  const seeds = [];
  for (let i = 0; i < count; i++) {
    let x = Math.random() * map.width;
    let z = Math.random() * map.depth;
    if (indoors(map, x, z)) {
      x = (x + 7) % map.width;
      z = (z + 5) % map.depth;
    }
    seeds.push({ x, z, y: Math.random() * 9, drift: 0.4 + Math.random() * 0.5 });
    positions.set([x, seeds[i].y, z, x + 0.04, seeds[i].y - 0.38, z], i * 6);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  const lines = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({ color: 0xc5d5de, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  lines.frustumCulled = false;
  return { lines, seeds, positions };
}

function motes(map, warm) {
  const count = 220;
  const positions = new Float32Array(count * 3);
  const seeds = [];
  for (let i = 0; i < count; i++) {
    seeds.push({
      x: Math.random() * map.width,
      z: Math.random() * map.depth,
      y: 0.6 + Math.random() * 3.4,
      p: Math.random() * Math.PI * 2,
    });
    positions.set([seeds[i].x, seeds[i].y, seeds[i].z], i * 3);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  const points = new T.Points(
    geometry,
    new T.PointsMaterial({
      color: warm ? 0xffe2b0 : 0xd5e4ea,
      size: warm ? 0.045 : 0.03,
      transparent: true,
      opacity: warm ? 0.38 : 0.22,
      depthWrite: false,
    }),
  );
  points.frustumCulled = false;
  return { points, seeds, positions };
}

function spray(origin) {
  const count = 90;
  const positions = new Float32Array(count * 3);
  const seeds = Array.from({ length: count }, (_, i) => ({
    a: (i / count) * Math.PI * 2,
    r: 0.15 + (i % 7) * 0.08,
    y: Math.random(),
  }));
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  const points = new T.Points(
    geometry,
    new T.PointsMaterial({
      color: 0xd7f1f6,
      size: 0.05,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  points.position.set(origin.x, 0.7, origin.z);
  return { points, seeds, positions };
}

export function atmosphere(scene, map) {
  const alpine = map.id === 'blackridge';
  const weather = alpine ? rain(map) : motes(map, true);
  scene.add(alpine ? weather.lines : weather.points);
  const fountain = map.blocks.find((b) => b.kind === 'fountain');
  const jet = fountain ? spray(fountain) : null;
  if (jet) scene.add(jet.points);
  const mist = alpine ? motes(map, false) : null;
  if (mist) scene.add(mist.points);

  return (time, camera) => {
    const inside = indoors(map, camera.position.x, camera.position.z);
    if (alpine) {
      weather.lines.visible = !inside;
      for (let i = 0; i < weather.seeds.length; i++) {
        const s = weather.seeds[i];
        const y = (((s.y - time * 7.4) % 9) + 9) % 9;
        const x = s.x + Math.sin(time * 0.7 + i) * 0.15;
        weather.positions.set([x, y, s.z, x + 0.05, y - 0.42, s.z + 0.02], i * 6);
      }
      weather.lines.geometry.attributes.position.needsUpdate = true;
    } else {
      for (let i = 0; i < weather.seeds.length; i++) {
        const s = weather.seeds[i];
        weather.positions.set(
          [s.x + Math.sin(time * 0.25 + s.p) * 0.4, s.y + Math.sin(time * 0.6 + s.p) * 0.18, s.z],
          i * 3,
        );
      }
      weather.points.geometry.attributes.position.needsUpdate = true;
    }
    if (mist) {
      mist.points.visible = !inside;
      for (let i = 0; i < mist.seeds.length; i++) {
        const s = mist.seeds[i];
        mist.positions.set([s.x, 0.35 + ((s.y + time * 0.08) % 1.4), s.z], i * 3);
      }
      mist.points.geometry.attributes.position.needsUpdate = true;
    }
    if (jet) {
      for (let i = 0; i < jet.seeds.length; i++) {
        const s = jet.seeds[i];
        const rise = (s.y + time * 0.9) % 1;
        jet.positions.set([Math.cos(s.a) * s.r * rise, rise * 1.35, Math.sin(s.a) * s.r * rise], i * 3);
      }
      jet.points.geometry.attributes.position.needsUpdate = true;
    }
  };
}
