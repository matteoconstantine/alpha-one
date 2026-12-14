// Render transparent UI plates from the actual in-game rigs. Offline only:
// CHROME_BIN=/path/to/chrome node scripts/bake-armory.mjs
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  // Resolve the local ES modules without starting a server or loading a map.
  await page.route('http://studio.local/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/') {
      return route.fulfill({
        contentType: 'text/html',
        body: `<script type="importmap">{"imports":{
          "three":"/node_modules/three/build/three.module.js",
          "three/addons/":"/node_modules/three/examples/jsm/"
        }}</script>`,
      });
    }
    return route.fulfill({ path: `.${pathname}` });
  });
  await page.goto('http://studio.local/');
  const images = await page.evaluate(async () => {
    const T = await import('three');
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    const { createViewModel, createActor } = await import('/src/models.js');
    const { fieldBag } = await import('/src/field-bag.js');
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(800, 400);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.27;
    const scene = new T.Scene();
    scene.environment = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
    const camera = new T.OrthographicCamera(-1, 1, 0.5, -0.5, 0.01, 12);
    camera.position.z = 3;
    const key = new T.DirectionalLight(0xffefe3, 3.7);
    key.position.set(-3, 5, 2);
    const rim = new T.DirectionalLight(0xe5edee, 4);
    rim.position.set(1, 2, -2);
    scene.add(key, rim, new T.HemisphereLight(0xcce9ff, 0x655c5a, 1.35));
    return ['pistol', 'smg', 'rifle', 'armor', 'kit'].map((id, i) => {
      let item;
      if (id === 'kit') {
        item = fieldBag(true);
        item.rotation.set(0.21, -0.52, 0);
      } else if (id === 'armor') {
        const { trunk } = createActor(0).userData.joints;
        item = trunk.children.find((node) => node.isMesh);
        item.rotation.set(0.13, -2.56, 0);
      } else {
        const { frame, left, right } = createViewModel(i).userData.joints;
        frame.remove(left, right);
        item = frame;
        item.rotation.set(0.16, 1.23, 0.11, 'ZXY');
      }
      scene.add(item);
      item.position.set(0, 0, 0);
      const box = new T.Box3().setFromObject(item, true);
      const size = box.getSize(new T.Vector3());
      const scale = 0.92 / Math.max(size.x * 0.5, size.y);
      item.scale.setScalar(scale);
      item.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-scale);
      renderer.render(scene, camera);
      scene.remove(item);
      return [id, renderer.domElement.toDataURL('image/webp', 0.95).split(',')[1]];
    });
  });
  for (const [id, data] of images) {
    await writeFile(`public/art/gear-${id}.webp`, Buffer.from(data, 'base64'));
  }
} finally {
  await browser.close();
}
