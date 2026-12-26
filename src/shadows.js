import * as T from 'three';

// Architecture fills the whole 4K map but never moves. Cache it once, and
// rasterize just the articulated figures and case into a second depth layer.
// Matching orthographic projections lets both layers use the same coordinates.
export class MovingShadows {
  constructor(scene, sun, actors) {
    const stationary = sun.shadow;
    stationary.autoUpdate = false;
    stationary.needsUpdate = true;
    stationary.camera.layers.set(2);
    scene.traverse((obj) => {
      if (obj.castShadow) obj.layers.enable(2);
    });
    for (const group of actors) {
      group.traverse((obj) => {
        if (obj.castShadow) obj.layers.enable(1);
      });
    }
    const camera = (this.camera = stationary.camera.clone());
    camera.position.copy(sun.position);
    camera.lookAt(sun.target.position);
    camera.layers.set(1);
    this.depth = new T.MeshDepthMaterial({ colorWrite: false, side: T.DoubleSide });
    const size = Math.min(stationary.mapSize.x, 1536);
    const atlas = new T.DepthTexture(size, size);
    atlas.compareFunction = T.LessEqualCompare;
    atlas.minFilter = atlas.magFilter = T.LinearFilter;
    this.target = new T.WebGLRenderTarget(size, size, { depthTexture: atlas });

    const receivers = new Set();
    scene.traverse((obj) => {
      if (obj.receiveShadow && obj.material?.isMeshStandardMaterial) receivers.add(obj.material);
    });
    for (const material of receivers) {
      const prepare = material.onBeforeCompile.bind(material);
      const key = material.customProgramCacheKey();
      material.customProgramCacheKey = () => key + '/moving-shadows';
      material.onBeforeCompile = (shader, renderer) => {
        prepare(shader, renderer);
        shader.uniforms.movingDepth = { value: atlas };
        shader.fragmentShader =
          'uniform highp sampler2DShadow movingDepth;\n' +
          shader.fragmentShader.replace(
            '#include <lights_fragment_end>',
            `#include <lights_fragment_end>
            #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
              vec3 shadowUV = vDirectionalShadowCoord[0].xyz;
              shadowUV.z -= .00018;
              float penumbra = texture(movingDepth, shadowUV);
              reflectedLight.directDiffuse *= penumbra;
              reflectedLight.directSpecular *= penumbra;
            #endif`,
          );
      };
    }
  }

  draw(renderer, scene) {
    const target = renderer.getRenderTarget();
    const material = scene.overrideMaterial;
    scene.overrideMaterial = this.depth;
    renderer.setRenderTarget(this.target);
    try {
      renderer.clearDepth();
      renderer.render(scene, this.camera);
    } finally {
      renderer.setRenderTarget(target);
      scene.overrideMaterial = material;
    }
  }

  dispose() {
    this.target.dispose();
    this.depth.dispose();
  }
}
