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
  switch (type) {
    case 'light':
      return new T.MeshBasicMaterial({ ...options, color: new T.Color().setScalar(2.45) });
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
    clock: { value: 0 },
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
      uniform float rain, aggregateGain, clock;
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
          // A single expanding ring in each irregularly timed patch. Fade
          // subpixel ripples in the distance to keep the horizon stable.
          if (rain > .1 && vViewPosition.z < 12.) {
            vec2 cell = vNormalMapUv * 18.;
            vec2 p = fract(cell) - .5;
            float seed = fract(dot(floor(cell), vec2(.3419, .618)));
            float life = fract(clock * 1.15 + seed);
            float wave = (length(p) - life * .48) * 42.;
            ripple += p * exp(-wave*wave*.14) * sin(wave) * (1. - life)
                    * (1. - smoothstep(3., 12., vViewPosition.z));
          }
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
  const position = new T.Vector3();
  const orientation = new T.Quaternion();
  let lastTime = -1,
    lastFov;
  // The reflector matrix belongs to its image. Reusing the pair projects
  // the last world-space reflection correctly as the viewer turns. Refresh
  // immediately for movement, zoom or cuts, and at 15 Hz for moving figures.
  floor.onBeforeRender = (renderer, scene, camera) => {
    const now = (uniforms.clock.value = scene.userData.elapsed ?? 0);
    if (!uniforms.useMirror.value) return;
    if (
      !scene.userData.refreshWater &&
      now - lastTime < 1 / 15 &&
      position.distanceToSquared(camera.position) < 0.016 &&
      Math.abs(orientation.dot(camera.quaternion)) > 0.998 &&
      Math.abs(camera.fov - lastFov) < 3
    )
      return;
    scene.userData.refreshWater = false;
    lastTime = now;
    lastFov = camera.fov;
    orientation.copy(camera.quaternion);
    position.copy(camera.position);
    reflect.call(floor, renderer, scene, camera);
  };
  return (width, height, hdr) => {
    scene.userData.refreshWater = true;
    uniforms.useMirror.value = hdr;
    uniforms.reflection.value = hdr ? floor.getRenderTarget().texture : surface.map;
    if (hdr)
      floor
        .getRenderTarget()
        .setSize(Math.max(1, Math.round(width * 0.7)), Math.max(1, Math.round(height * 0.7)));
  };
}
