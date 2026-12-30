import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { createActor, animateActor, createViewModel, animateViewModel } from '../src/models.js';
import { ViewMotion } from '../src/view-motion.js';
import { WEAPONS } from '../src/sim.js';
import { maps, skylines } from '../src/maps.js';
import { eyeHeight } from '../src/spatial.js';

test('the new skyline footprints are entirely outside the playable sites', () => {
  for (const { id, width, depth } of maps) {
    assert.ok(skylines[id].length);
    for (const { x, z, w, d } of skylines[id]) {
      assert.ok(
        x + w / 2 < 0 || x - w / 2 > width || z + d / 2 < 0 || z - d / 2 > depth,
        `${id}: tower at ${x},${z} enters the arena`,
      );
    }
  }
});

test('both squads and the civilian stay grounded and match the simulated eye and hit heights', () => {
  for (const team of [0, 1, 2]) {
    const variants = new Set();
    const count = team === 2 ? 1 : 5;
    for (let i = 0; i < count; i++) {
      const model = createActor(team, i);
      const { joints } = model.userData;
      variants.add(joints.head.children[0].geometry);
      assert.equal(Boolean(joints.flare), team !== 2);
      for (const crouch of [0, 0.5, 1]) {
        animateActor(model, { crouch });
        model.updateMatrixWorld();
        const eyes = joints.head.localToWorld(new Vector3(0, 0.163, -0.09));
        const height = eyeHeight({ crouch });
        assert.ok(Math.abs(eyes.y - height) < 0.03);
        assert.ok(Math.abs(new Box3().setFromObject(model, true).max.y - height - 0.2) < 0.05);
        for (const foot of [joints['ankle-1'], joints.ankle1]) {
          assert.ok(Math.abs(new Box3().setFromObject(foot, true).min.y) < 0.001);
        }
      }
      const copy = createActor(team, i).userData.joints;
      assert.notEqual(joints.head, copy.head);
      assert.equal(joints.head.children[0].geometry, copy.head.children[0].geometry);
    }
    assert.equal(variants.size, count);
  }
});

for (const [index, { id }] of Object.values(WEAPONS).entries()) {
  test(`${id}: sight stays centered during aimed movement and recoil, rig recovers after reload`, () => {
    const model = createViewModel(index);
    const { reticle, left, core, flare, eject } = model.userData.joints;
    const origin = new Vector3();
    const home = left.position.clone();
    const closed = core.position.clone();
    const camera = new PerspectiveCamera(64, 16 / 9, 0.01, 5);
    for (const kick of [0, 0.5, 1]) {
      animateViewModel(model, {
        time: 1 + kick,
        speed: 2.6,
        strafe: -1,
        swayX: 0.07,
        swayY: -0.03,
        aim: 1,
        fire: kick,
        kick,
      });
      reticle.getWorldPosition(origin).project(camera);
      assert.ok(Math.hypot(origin.x, origin.y) < 1e-6 && Math.abs(origin.z) < 1);
      assert.equal(flare.visible, kick > 0);
      assert.ok(eject.getWorldPosition(origin).x > 0);
    }
    animateViewModel(model, { reload: 0.5 });
    assert.ok(left.position.distanceTo(home) > 30);
    assert.ok(core.position.distanceTo(closed) > 30);
    animateViewModel(model, {});
    assert.ok(left.position.equals(home) && core.position.equals(closed));
    assert.equal(flare.visible, false);
  });
}

test('zoom, pulse and critically damped return are independent of rendering cadence', () => {
  const run = (steps) => {
    const motion = new ViewMotion();
    motion.fire('rifle');
    assert.equal(motion.flash, 1);
    for (let i = 0; i < steps; i++) {
      motion.update(0.12 / steps, { weapon: 'rifle', alive: true, aim: true }, 0, 0);
      motion.settle(0.12 / steps);
    }
    assert.equal(motion.flash, 0);
    assert.ok(motion.kick > 0 && motion.kick < 0.25);
    assert.ok(motion.fov < 60 && motion.fov > 44);
    return motion;
  };
  const slow = run(3),
    fast = run(18);
  assert.ok(Math.abs(slow.fov - fast.fov) < 1e-8);
  assert.ok(Math.abs(slow.kick - fast.kick) < 1e-8);
  fast.settle(1);
  assert.ok(fast.kick < 0.0001);
});

test('only explicit sprint lowers the rig and aim, interactions or a slot change take priority', () => {
  const view = { weapon: 'smg', alive: true, sprint: true };
  const motion = new ViewMotion();
  motion.look(0.4, -0.3);
  motion.update(0.5, view, 6.65, 0.8);
  assert.ok(motion.sprint > 0.9 && motion.stride > 0 && motion.swayX > 0 && motion.swayY < 0);
  motion.update(0.4, { ...view, sprint: false }, 4.8, 0);
  assert.ok(motion.sprint < 0.01);
  motion.update(0.5, view, 4.8, 0);
  motion.update(0.4, { ...view, aim: true }, 4.8, 0);
  assert.ok(motion.sprint < 0.01 && motion.aim > 0.99);
  motion.update(0.4, { ...view, aim: true, reload: 1 }, 4.8, 0);
  assert.ok(motion.sprint < 0.01 && motion.aim < 0.01);
  motion.fire('smg');
  motion.update(0.2, view, 4.8, 0);
  assert.ok(motion.sprint < 0.01);
  motion.update(0.5, { ...view, acting: true }, 0, 0);
  assert.ok(motion.action > 0.99 && motion.sprint < 0.01);
  motion.update(0.5, view, 0, 0);
  assert.ok(motion.action < 0.01);
  motion.update(1 / 60, { ...view, weapon: 'pistol', sprint: false }, 0, 0);
  assert.ok(motion.action > 0.7);
  motion.reset();
  assert.deepEqual(motion, new ViewMotion());
});
