import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// The offline bake packs occlusion, roughness and metalness into R/G/B.
// All three maps sample the same GPU texture; only albedo is decoded from sRGB.
export async function loadSurfaces(map, sky, aniso) {
  const loader = new T.TextureLoader();
  const library = {};
  async function load(path, color = false) {
    const tex = await loader.loadAsync(`/${path}.webp`);
    if (color) tex.colorSpace = T.SRGBColorSpace;
    tex.name = path;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    // Keep the costly anisotropic taps for visible lettering and albedo.
    // Normal and packed data already have filtered mip chains.
    tex.anisotropy = color ? aniso : 1;
    return tex;
  }
  async function surface(name, scan = false) {
    const prefix = `${scan ? 'world' : 'surfaces'}/${name}`;
    const [base, normal, orm] = await Promise.all([
      load(scan ? prefix : `${prefix}-color`, true),
      load(`${prefix}-normal`),
      scan ? null : load(`${prefix}-orm`),
    ]);
    library[name] = {
      map: base,
      normalMap: normal,
      roughnessMap: orm,
      metalnessMap: orm,
      aoMap: orm,
      metalness: orm ? 1 : 0,
      roughness: orm ? 1 : 0.82,
    };
  }
  const paving = map.id === 'sunfall';
  const [panorama, fir] = await Promise.all([
    load(`world/${sky}`, true),
    map.id === 'blackridge' ? load('world/fir', true) : null,
    surface('wall', true),
    surface('steel'),
    surface('wood'),
    ...(paving
      ? [surface('yard', true), surface('leaf'), surface('stucco')]
      : [surface('asphalt'), surface('panel'), surface('sheet')]),
  ]);
  panorama.wrapT = T.ClampToEdgeWrapping;
  return { ...library, panorama, fir };
}

export function siteMaterial(type, maps, atlas, instanced) {
  const closed = instanced && type !== 'leaf' && type !== 'pine';
  const options = { vertexColors: !instanced, side: closed ? T.FrontSide : T.DoubleSide };
  const lit = (strength) =>
    new T.MeshBasicMaterial({
      ...options,
      color: new T.Color().setScalar(strength),
    });
  switch (type) {
    case 'neon':
      return lit(7.5);
    case 'light':
      return lit(3.8);
    case 'display': {
      const display = lit(3.15);
      display.map = atlas;
      return display;
    }
    case 'label':
      return new T.MeshStandardMaterial({ ...options, map: atlas, alphaTest: 0.34, roughness: 0.56 });
    case 'glass':
      return new T.MeshStandardMaterial({
        ...options,
        metalness: 0.64,
        roughness: 0.115,
        envMapIntensity: 1.2,
      });
    case 'distant':
      return new T.MeshLambertMaterial(options);
    case 'pine':
      return new T.MeshLambertMaterial({ ...options, map: maps.fir, alphaTest: 0.47 });
    default: {
      const name = type === 'concrete' ? 'panel' : type === 'stone' ? 'wall' : type;
      const strength = type === 'sheet' ? 1.2 : type === 'leaf' ? 0.46 : 0.8;
      return new T.MeshStandardMaterial({
        ...options,
        ...maps[name],
        normalScale: new T.Vector2(strength, strength),
      });
    }
  }
}

// One mirror covers all standing water. The reflected view is obliquely
// clipped at grade; the original UV remains available for metre-scale paint.
export function wetGround(scene, map, surface, paint, mask, wetness) {
  const { width: w, depth: d } = map;
  const paving = map.id === 'sunfall';
  const floor = new Reflector(new T.PlaneGeometry(w, d), {
    textureWidth: 1,
    textureHeight: 1,
    clipBias: 0.002,
    multisample: 0,
  });
  const mirror = floor.material.uniforms;
  floor.material.dispose();
  for (const tex of [surface.map, surface.normalMap, surface.roughnessMap]) {
    tex?.repeat.set(w / 4, d / 4);
  }
  const material = new T.MeshStandardMaterial({
    ...surface,
    map: paint,
    normalScale: new T.Vector2(0.74, 0.74),
  });
  const uniforms = {
    groundDetail: { value: surface.map },
    wetMask: { value: mask },
    rain: { value: wetness },
    // Normalize the lighter promenade scan separately from the dark asphalt.
    aggregateGain: { value: paving ? 2.05 : 4.25 },
    reflection: mirror.tDiffuse,
    mirrorMatrix: mirror.textureMatrix,
    useMirror: { value: false },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      `uniform mat4 mirrorMatrix;
      varying vec4 mirrorUV;
      ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        mirrorUV = mirrorMatrix * vec4(position, 1.);`,
      );
    shader.fragmentShader =
      `
      uniform sampler2D groundDetail, wetMask, reflection;
      uniform float rain, aggregateGain;
      uniform bool useMirror;
      varying vec4 mirrorUV;
      ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          /* glsl */ `#include <map_fragment>
        vec3 grain = texture2D(groundDetail, vNormalMapUv).rgb;
        float level = texture2D(wetMask, vMapUv).r + rain * .28;
        level += .034 * (luminance(grain) * aggregateGain - .5);
        float dampness = smoothstep(.41,.68,level);
        float wet = smoothstep(.661,.695,level);
        float paint = smoothstep(.2,.55,max(diffuseColor.r, max(diffuseColor.g,diffuseColor.b)));
        vec3 aggregate = clamp(grain * aggregateGain, vec3(.08), vec3(1.54));
        diffuseColor.rgb *= mix(aggregate, vec3(1.), .56 * paint);
        diffuseColor.rgb *= 1. - .32 * dampness - .18 * wet;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `#include <roughnessmap_fragment>
        roughnessFactor = mix(max(.55, roughnessFactor) - .27 * dampness, .055, wet);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `#include <normal_fragment_maps>
        vec2 ripple = (normal - nonPerturbedNormal).xy;
        normal = normalize(mix(normal, nonPerturbedNormal, .975 * wet));
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
        if (useMirror && wet > .001 && mirrorUV.w > 0.) {
          vec2 st = mirrorUV.xy / mirrorUV.w + ripple * vec2(.018,.055);
          vec2 edge = min(st, 1. - st);
          float coverage = smoothstep(.0,.035,min(edge.x, edge.y));
          float facing = saturate(dot(normal,normalize(vViewPosition)));
          float fresnel = .15 + .77 * pow(1. - facing, 3.);
          vec3 mirrored = texture2D(reflection,st).rgb;
          // Replace indirect sky specular where actual reflected geometry
          // is available; keep the direct solar glint and local flashes.
          vec3 water = reflectedLight.directSpecular + mix(totalDiffuse, mirrored, fresnel);
          outgoingLight = mix(outgoingLight,water,wet * coverage);
        }
        #include <opaque_fragment>`,
        );
  };
  material.addEventListener('dispose', () => {
    surface.map.dispose();
    mask.dispose();
    floor.getRenderTarget().dispose();
  });
  floor.material = material;
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(w / 2, 0, d / 2);
  floor.receiveShadow = true;
  scene.add(floor);
  const reflect = floor.onBeforeRender;
  let refresh = 0,
    frame = 0;
  floor.onBeforeRender = function (...args) {
    if (refresh && frame++ % refresh === 0) reflect.apply(this, args);
  };
  return (width, height, quality) => {
    const fraction = [0, 0.43, 0.7][quality];
    refresh = [0, 2, 1][quality];
    frame = 0;
    uniforms.useMirror.value = refresh > 0;
    uniforms.reflection.value = refresh ? floor.getRenderTarget().texture : surface.map;
    floor
      .getRenderTarget()
      .setSize(Math.max(1, Math.round(width * fraction)), Math.max(1, Math.round(height * fraction)));
  };
}
