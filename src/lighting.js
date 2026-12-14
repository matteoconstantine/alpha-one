import * as T from 'three';

// Sun direction, skylight and fog share a linear palette. The photographic
// panoramas supply cloud detail, not the light source or dynamic range.
export const skies = {
  blackridge: {
    clouds: 'mist',
    rotation: 2.45,
    fog: 0.011,
    haze: 0x97a8a7,
    shafts: 0.006,
    sun: [-0.88, 1.09, 0.58],
    sunlight: 0xffe4c0,
    power: 3.35,
    zenith: 0x527592,
    horizon: 0xc5d3d2,
    bounce: 0x897d6a,
    wet: 0.34,
    exposure: 0.93,
  },
  'port-ember': {
    clouds: 'clouds',
    rotation: 0.18,
    fog: 0.0114,
    haze: 0xb9c1bf,
    shafts: 0.004,
    sun: [0.83, 0.92, 0.49],
    sunlight: 0xffdbaf,
    power: 3.65,
    zenith: 0x547a96,
    horizon: 0xe6d4ba,
    bounce: 0x948374,
    wet: 0.27,
    exposure: 0.94,
  },
  sunfall: {
    clouds: 'clouds',
    rotation: 1.7,
    fog: 0.009,
    haze: 0xb6d1d7,
    shafts: 0.003,
    sun: [-0.85, 1.45, 0.51],
    sunlight: 0xffebca,
    power: 3.95,
    zenith: 0x337fb3,
    horizon: 0xc3e0ea,
    bounce: 0xcba878,
    wet: 0.04,
    exposure: 0.87,
  },
};

function skyDome(t, panorama, direction) {
  const material = new T.ShaderMaterial({
    name: 'Layered sky radiance',
    uniforms: {
      panorama: { value: panorama },
      arc: { value: t.rotation },
      towardsSun: { value: direction },
      sunlight: { value: new T.Color(t.sunlight) },
      horizon: { value: new T.Color(t.horizon) },
      zenith: { value: new T.Color(t.zenith) },
      ground: { value: new T.Color(t.bounce) },
    },
    depthWrite: false,
    side: T.BackSide,
    vertexShader: /* glsl */ `
      varying vec3 direction;
      void main() {
        direction = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D panorama;
      uniform vec3 towardsSun, sunlight, horizon, zenith, ground;
      uniform float arc;
      varying vec3 direction;
      void main() {
        vec3 d = normalize(direction);
        vec2 uv = vec2((atan(d.z,d.x) + arc) * .15915494 + .5, asin(d.y) * .31830989 + .5);
        vec3 cloud = texture2D(panorama, uv).rgb;
        float mu = max(0., dot(d, towardsSun));
        float air = exp(-max(d.y, 0.) * 4.5);
        vec3 sky = mix(zenith, horizon, air);
        sky *= .44 + .85 * luminance(cloud);
        sky += .55 * cloud;
        // Forward scattering widens near the horizon, with a separate HDR
        // solar disc for the low roughness mips of the reflection probe.
        sky += sunlight * (.55 * pow(mu, 8.) + 1.15 * pow(mu, 95.)
                          + 5. * pow(mu, 680.) + 35. * smoothstep(.99976, .99994, mu));
        sky = mix(.32 * ground, sky, smoothstep(-.21,.02,d.y));
        gl_FragColor = vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const dome = new T.Mesh(new T.BoxGeometry(2, 2, 2), material);
  dome.frustumCulled = false;
  dome.renderOrder = 10;
  return dome;
}

export function lightSite(renderer, scene, hands, map, panorama, hdr) {
  const t = skies[map.id];
  renderer.toneMappingExposure = t.exposure;
  scene.fog = new T.FogExp2(t.haze, t.fog);
  const direction = new T.Vector3(...t.sun).normalize();
  const dome = skyDome(t, panorama, direction);
  scene.add(dome);
  let probe;
  if (hdr) {
    // fromScene captures all six faces of a half-float cubemap, then filters
    // its roughness mips. Capture once per deployment, before actors appear.
    const pmrem = new T.PMREMGenerator(renderer);
    try {
      probe = pmrem.fromScene(scene, 0, 0.01, 300, { size: 256 });
      scene.environment = hands.environment = probe.texture;
    } finally {
      pmrem.dispose();
    }
  }
  scene.environmentIntensity = 0.68;
  hands.environmentIntensity = 0.78;
  const sun = new T.DirectionalLight(t.sunlight, t.power);
  sun.target.position.set(map.width / 2, 2, map.depth / 2);
  sun.position.copy(sun.target.position).addScaledVector(direction, 74);
  const shadow = sun.shadow;
  Object.assign(shadow.camera, { left: -37, right: 37, top: 37, bottom: -37, near: 0.5, far: 140 });
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -0.00012;
  shadow.normalBias = 0.024;
  const rim = new T.DirectionalLight(0xc7d7df, 0.38);
  rim.position.set(-direction.x, 0.24, -direction.z);
  scene.add(sun, sun.target, rim, new T.HemisphereLight(0xdde5eb, t.bounce, hdr ? 0.8 : 1.8));
  return {
    sun,
    direction,
    haze: t.shafts,
    setShadowSize(size) {
      sun.castShadow = size > 0;
      if (shadow.mapSize.x === size) return;
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(size, size);
      shadow.radius = size === 4096 ? 2.25 : 1.36;
    },
    dispose() {
      hands.environment = scene.environment = null;
      probe?.dispose();
      panorama.dispose();
    },
  };
}
