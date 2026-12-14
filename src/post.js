import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const fullscreen = /* glsl */ `
  varying vec2 uvScreen;
  void main() {
    uvScreen = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

// Read the *world* depth before the separate first-person pass clears it.
// Reconstruct positions instead of redrawing the level for a normal buffer.
const atmosphere = /* glsl */ `
  varying vec2 uvScreen;
  uniform sampler2D tDiffuse, sceneDepth;
  uniform sampler2DShadow sunDepth;
  uniform mat4 viewToSun;
  uniform vec2 lens, planes;
  uniform vec3 sunlight, sunView;
  uniform float haze;

  vec3 positionAt(vec2 uv) {
    float depth = texture2D(sceneDepth, uv).x;
    float z = planes.x / (1. - depth * planes.y);
    return vec3((uv * 2. - 1.) * lens, -1.) * z;
  }

  float contact(vec3 p, vec3 n, float noise) {
    // A spiral of view-space offsets with finite support avoids halos
    // around far silhouettes and keeps the radius constant as FOV changes.
    float radius = min(.78, -.11 * p.z);
    vec2 scale = radius / (-2. * p.z * lens);
    float rad = 6.283185 * noise;
    vec2 dir = vec2(cos(rad), sin(rad));
    float sum = 0.;
    for (int i = 0; i < AO_SAMPLES; ++i) {
      float r = (float(i) + .65) / float(AO_SAMPLES);
      vec3 offset = positionAt(uvScreen + dir * scale * r) - p;
      float len2 = max(dot(offset, offset), .00001);
      float weight = max(0., 1. - len2 / (radius * radius));
      sum += max(0., dot(n, offset) * inversesqrt(len2) - .09) * weight;
      dir = mat2(-.73737, .67549, -.67549, -.73737) * dir;
    }
    return 1. - min(.42, 1.7 * sum / float(AO_SAMPLES));
  }

  vec3 shafts(vec3 p, float noise) {
    // Integrate just the sunlit fraction of the actual line of sight.
    // The orthographic light transform lets us step in shadow space.
    float lengthM = min(length(p), 46.);
    vec3 ray = normalize(p);
    vec3 stepSun = mat3(viewToSun) * ray * (lengthM / float(FOG_SAMPLES));
    vec3 pos = viewToSun[3].xyz + stepSun * noise;
    float light = 0.;
    for (int i = 0; i < FOG_SAMPLES; ++i) {
      light += texture(sunDepth, pos);
      pos += stepSun;
    }
    float alignment = max(dot(ray, sunView), 0.);
    float phase = .055 + .5 * pow(alignment, 6.) + 1.25 * pow(alignment, 44.);
    return sunlight * phase * (1. - exp(-lengthM * haze)) * light / float(FOG_SAMPLES);
  }

  void main() {
    vec3 base = texture2D(tDiffuse, uvScreen).rgb;
    vec3 p = positionAt(uvScreen);
    vec3 normal = normalize(cross(dFdx(p), dFdy(p)));
    float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
    if (-p.z < 60.) base *= contact(p, normal, jitter);
    gl_FragColor = vec4(base + shafts(p, jitter), 1.);
  }
`;

// Saturated optics can be bright even at low luminance. Bound only the
// *scattered* energy: a tiny solar glint on water shouldn't veil the level.
const highlights = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tDiffuse;
  uniform float luminosityThreshold, smoothWidth;
  void main() {
    vec3 c = texture2D(tDiffuse,vUv).rgb;
    float peak = max(c.r, max(c.g,c.b));
    float key = max(luminance(c), peak * .64);
    float mask = smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, key);
    gl_FragColor = vec4(c * (mask * min(1., 4. / max(.01, peak))), mask);
  }
`;

// Bloom and the viewmodel stay in linear HDR until the final display transform.
const film = /* glsl */ `
  varying vec2 uvScreen;
  uniform sampler2D tDiffuse;
  uniform vec2 pixel;
  uniform float focus;

  vec3 smoothEdge(vec2 uv) {
    vec3 c = texture2D(tDiffuse, uv).rgb;
    vec3 n = texture2D(tDiffuse, uv + vec2(0., pixel.y)).rgb;
    vec3 s = texture2D(tDiffuse, uv - vec2(0., pixel.y)).rgb;
    vec3 e = texture2D(tDiffuse, uv + vec2(pixel.x, 0.)).rgb;
    vec3 w = texture2D(tDiffuse, uv - vec2(pixel.x, 0.)).rgb;
    vec2 gradient = vec2(luminance(e - w), luminance(n - s));
    float contrast = length(gradient);
    vec2 tangent = vec2(-gradient.y, gradient.x) / (contrast + .001);
    vec2 offset = pixel * tangent * .82;
    vec3 line = .5 * (texture2D(tDiffuse, uv - offset).rgb + texture2D(tDiffuse, uv + offset).rgb);
    float blend = .56 * smoothstep(.035, .25, contrast / (.12 + luminance(c)));
    return mix(c, line, blend);
  }

  void main() {
    vec3 rgb = smoothEdge(uvScreen);
    float luma = luminance(rgb);
    // Cool shadows, warm highlights and a soft lens falloff.
    rgb *= mix(vec3(.86, .996, 1.085), vec3(1.045, 1.01, .965), smoothstep(.012, .55, luma));
    rgb = mix(vec3(luma), rgb, 1.075);
    vec2 uv = uvScreen - .5;
    rgb *= 1. - (.26 + .16 * focus) * smoothstep(.045, .54, dot(uv, uv));
    gl_FragColor = vec4(max(vec3(0.), rgb), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
    gl_FragColor.rgb += (grain - .5) * .009;
  }
`;

class AtmospherePass extends ShaderPass {
  constructor(camera, sun, haze, ultra) {
    super(
      new T.ShaderMaterial({
        name: 'Sun shafts and contact occlusion',
        uniforms: {
          tDiffuse: { value: null },
          sceneDepth: { value: null },
          sunDepth: { value: null },
          viewToSun: { value: new T.Matrix4() },
          sunView: { value: new T.Vector3() },
          planes: { value: new T.Vector2(camera.near, 1 - camera.near / camera.far) },
          lens: { value: new T.Vector2() },
          sunlight: { value: sun.color },
          haze: { value: haze },
        },
        defines: { AO_SAMPLES: ultra ? 12 : 7, FOG_SAMPLES: ultra ? 18 : 9 },
        vertexShader: fullscreen,
        fragmentShader: atmosphere,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.camera = camera;
    this.sun = sun;
  }

  render(renderer, write, read) {
    const { camera, sun, uniforms } = this;
    const inv = camera.projectionMatrixInverse.elements;
    uniforms.lens.value.set(inv[0], inv[5]);
    uniforms.sceneDepth.value = read.depthTexture;
    uniforms.sunDepth.value = sun.shadow.map.depthTexture;
    uniforms.viewToSun.value.multiplyMatrices(sun.shadow.matrix, camera.matrixWorld);
    uniforms.sunView.value
      .subVectors(sun.position, sun.target.position)
      .transformDirection(camera.matrixWorldInverse);
    super.render(renderer, write, read);
  }
}

export class Cinema {
  constructor(renderer, scene, camera, hands, overlay, sun, haze, ultra) {
    const target = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      depthTexture: new T.DepthTexture(1, 1),
    });
    const composer = (this.composer = new EffectComposer(renderer, target));
    // Sizes below are the actual drawing-buffer dimensions, including DPR.
    composer.setPixelRatio(1);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new AtmospherePass(camera, sun, haze, ultra));
    const foreground = (this.foreground = new RenderPass(hands, overlay));
    foreground.clear = false;
    foreground.clearDepth = true;
    composer.addPass(foreground);
    // A luminance key in linear space selects super-white radiance only.
    // It includes reflective highlights without a second draw of all emitters.
    this.bloom = new UnrealBloomPass(new T.Vector2(64, 64), 0.245, 0.28, 1.22);
    this.bloom.materialHighPassFilter.fragmentShader = highlights;
    this.bloom.highPassUniforms.smoothWidth.value = 0.48;
    this.bloomScale = ultra ? 1 : 0.62;
    composer.addPass(this.bloom);
    this.film = new ShaderPass(
      new T.ShaderMaterial({
        name: 'Lens and film',
        uniforms: { tDiffuse: { value: null }, pixel: { value: new T.Vector2() }, focus: { value: 0 } },
        vertexShader: fullscreen,
        fragmentShader: film,
        depthTest: false,
        depthWrite: false,
      }),
    );
    composer.addPass(this.film);
  }

  resize(width, height) {
    this.composer.setSize(width, height);
    this.bloom.setSize(Math.max(32, width * this.bloomScale), Math.max(32, height * this.bloomScale));
    this.film.uniforms.pixel.value.set(1 / width, 1 / height);
  }

  draw(dt, alive, aim) {
    this.foreground.enabled = alive;
    this.film.uniforms.focus.value = aim;
    this.composer.render(dt);
  }

  dispose() {
    for (const pass of this.composer.passes) pass.dispose();
    // UnrealBloomPass doesn't release its high-pass material in r187.
    this.bloom.materialHighPassFilter.dispose();
    this.composer.dispose();
  }
}
