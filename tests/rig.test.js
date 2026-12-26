import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { createActor, createViewModel } from '../src/models.js';
import { batch } from '../src/viewmodel-parts.js';

test('the shared bevel keeps all faces outward, including thin raised trim', () => {
  const group = new Group();
  const parts = batch(group, true);
  parts.block(0xffffff, 0, 0, 0, 2, 17, 31, 3);
  parts.finish();
  const { index, attributes } = group.children[0].geometry;
  assert.equal(attributes.position.count, 24);
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) =>
      new Vector3().fromBufferAttribute(attributes.position, index.getX(i + j)),
    );
    assert.ok(b.sub(a).cross(c.sub(a)).dot(a) > 0);
  }
});

test('rig detail stays batched, indexed and shared across instances', () => {
  const left = createViewModel(0).userData.joints.left.children.find((child) => child.isMesh);
  for (const index of [0, 1, 2]) {
    const model = createViewModel(index);
    const { joints } = model.userData;
    assert.equal(joints.left.children.find((child) => child.isMesh).geometry, left.geometry);
    const twin = createViewModel(index).userData.joints;
    assert.notEqual(joints.left, twin.left);
    assert.notEqual(joints.reticle.material, twin.reticle.material);
    for (const [root, meshLimit, vertexLimit] of [
      [model, 8, 40000],
      [createActor(index), 9, 10000],
    ]) {
      let vertices = 0,
        meshes = 0;
      root.traverse((node) => {
        if (!node.isMesh) return;
        const { attributes, index } = node.geometry;
        assert.ok(index);
        assert.equal(attributes.position.count, attributes.uv.count);
        if (node.material.vertexColors) assert.ok(attributes.uv.array.every((x) => x >= 0 && x <= 1));
        assert.ok(attributes.position.array.every(Number.isFinite));
        vertices += attributes.position.count;
        meshes++;
      });
      assert.ok(vertices < vertexLimit, `${vertices} vertices`);
      assert.ok(meshes <= meshLimit, `${meshes} meshes`);
    }
  }
});
