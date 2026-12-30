import { test as base, expect } from '@playwright/test';

const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' || /GL_INVALID|WebGL: INVALID|WebGLProgram: Shader Error/.test(msg.text()))
        errors.push(msg.text());
    });
    await use(page);
    expect(errors).toEqual([]);
  },
});

// Observe actual programs used by the production bundle without exposing the
// renderer or the match on window. Compiling a shader alone isn't enough.
function observePasses() {
  const proto = WebGL2RenderingContext.prototype;
  const bind = proto.useProgram;
  const programs = new WeakMap();
  const keys = ['wetMask', 'sunDepth', 'sceneDepth', 'bloomStrength', 'focus'];
  window.activePasses = new Set();
  proto.useProgram = function (program) {
    bind.call(this, program);
    if (!program) return;
    if (!programs.has(program)) {
      programs.set(
        program,
        keys.filter((key) => this.getUniformLocation(program, key)),
      );
    }
    for (const key of programs.get(program)) window.activePasses.add(key);
  };
}

async function checkFrame(page) {
  const { passes, error, width } = await page.locator('#view').evaluate((canvas) => ({
    passes: Array.from(window.activePasses).sort(),
    error: canvas.getContext('webgl2').getError(),
    width: canvas.width,
  }));
  expect(error).toBe(0);
  expect(width).toBe(page.viewportSize().width);
  expect(passes).toEqual(['bloomStrength', 'focus', 'sceneDepth', 'sunDepth', 'wetMask']);
}

async function capture(page, testInfo, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), animations: 'disabled' });
}

test('lobby, local profile, consolidated settings and saved match setup', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Open Strike/);
  await expect(page.locator('.brand')).toHaveText('Open Strike');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Open Strike');
  const gear = page.getByRole('button', { name: 'Settings' });
  const mute = page.getByLabel('Mute sound');
  await expect(page.locator('#maps button')).toHaveCount(2);
  await expect(page.locator('#maps button')).toContainText(['BlackridgeTemperate', 'SunfallSubtropical']);
  await expect(page.locator('#levels button')).toHaveText(['Recruit', 'Pro', 'Specialist']);
  await expect(page.locator('#modes button')).toHaveText(['Hostage Rescue', 'Bomb Defusal']);
  await expect(page.locator('#roles')).toBeHidden();
  await expect(page.locator('#lobby nav, .shop, [data-action=armory], [data-buy]')).toHaveCount(0);
  await expect(page.locator('footer')).not.toContainText(/Controls|Audio/i);
  await capture(page, testInfo, 'lobby');
  await page.getByRole('button', { name: /Career.*Skill rank/ }).click();
  await expect(page.locator('#career')).toContainText('Complete a match');
  await expect(page.locator('#career')).toContainText('Local profile');
  await page.getByRole('button', { name: 'Close' }).click();
  await gear.click();
  await expect(page.locator('#settings select, [data-setting=quality]')).toHaveCount(0);
  const keys = page.locator('#settings .keys');
  await expect(keys.locator('kbd')).toHaveCount(16);
  await expect(keys).toContainText(/Sprint.*Shift.*Crouch.*C \/ Ctrl/);
  await expect(keys).toContainText(/Escort hostage.*Plant \/ Defuse/);
  await expect(keys).toContainText(/Tactical map.*M.*Mark \/ rally.*Q/);
  await expect(keys).not.toContainText(/walk|quiet/i);
  await mute.check();
  await page.getByLabel('Master volume').fill('37');
  await page.getByLabel('Mouse sensitivity').fill('54');
  await capture(page, testInfo, 'settings');
  await page.getByText('Done').click();
  await page.getByText('Specialist').click();
  await page.getByText('Sunfall').click();
  await page.getByText('Bomb Defusal').click();
  await page.locator('[data-role=attack]').click();
  await expect(page.locator('#brief')).toContainText('Plant at A or B');
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(['open-strike-v1']);
  await page.reload();
  await expect(page.locator('#levels [aria-pressed=true]')).toHaveText('Specialist');
  await expect(page.locator('#maps [aria-pressed=true]')).toContainText('Sunfall');
  await expect(page.locator('#modes [aria-pressed=true]')).toHaveText('Bomb Defusal');
  await expect(page.locator('#roles [aria-pressed=true]')).toHaveText('Attack');
  await capture(page, testInfo, 'setup');
  await gear.click();
  await expect(mute).toBeChecked();
  await expect(page.getByLabel('Master volume')).toHaveValue('37');
  await expect(page.getByLabel('Mouse sensitivity')).toHaveValue('54');
  await page.keyboard.press('Escape');
  for (const [width, height] of [
    [640, 400],
    [800, 500],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.deploy')).toBeInViewport({ ratio: 1 });
    const fits = await page.evaluate(() => {
      const title = document.createRange();
      title.selectNodeContents(document.querySelector('h1'));
      const brand = document.querySelector('.brand').getBoundingClientRect();
      const tools = document.querySelector('.tools').getBoundingClientRect();
      return title.getBoundingClientRect().right <= innerWidth && brand.right <= tools.left;
    });
    expect(fits).toBe(true);
  }
});

async function deploy(page, map, role) {
  // Pause between input samples even on software WebGL. Only advance the
  // browser clock; leave the real simulation, audio and renderer in charge.
  const start = Date.now();
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  await page.addInitScript(observePasses);
  await page.goto('/');
  await page.locator(`[data-map="${map}"]`).click();
  await page.locator(`[data-level="${role === 'attack' ? 2 : map}"]`).click();
  if (role !== 'rescue') {
    await page.locator('[data-mode=defusal]').click();
    await page.locator(`[data-role=${role}]`).click();
  }
  await page.locator('.deploy').click();
  // The loading dialog paints twice before the async scene load starts.
  await page.clock.runFor(48);
  await expect(page.locator('#round.buy .shop')).toBeVisible({ timeout: 60000 });
  await page.locator('.shop img').evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
  await checkFrame(page);
}

for (const [map, name] of ['Blackridge', 'Sunfall'].entries()) {
  for (const role of ['rescue', 'attack', 'defend']) {
    test(`${name} / ${role}: deploy, buy, play and leave`, async ({ page }, testInfo) => {
      test.setTimeout(180000);
      await page.setViewportSize({ width: 1024, height: 640 });
      await deploy(page, map, role);
      const defender = role === 'defend';
      await expect(page.locator('#round')).toContainText(name);
      await expect(page.locator('[data-buy=kit]')).toHaveCount(defender ? 1 : 0);
      await expect(page.locator('[data-buy=rifle]')).toBeDisabled();
      await expect(page.locator('[data-buy=pistol]')).toContainText('Equipped');
      await capture(page, testInfo, 'buy');
      await page.locator('[data-buy=smg]').click();
      await page.locator(defender ? '[data-buy=kit]' : '[data-buy=armor]').click();
      await expect(page.locator('.shop-head b')).toHaveText(defender ? '$200' : '$0');
      await page.evaluate(() => window.activePasses.clear());
      await page.locator('[data-action=ready]').click();
      await page.clock.fastForward(200);
      await expect(page.locator('#hud')).toBeVisible();
      await expect(page.locator('.shop')).toHaveCount(0);
      await expect(page.locator('#blue')).toContainText('Allies · 5');
      await expect(page.locator('#red')).toContainText('Hostiles · 5');
      await expect(page.locator('#objective')).toContainText(
        { rescue: 'Hostage', defend: 'Defend', attack: 'Plant' }[role],
      );
      if (defender) await expect(page.locator('#stance')).toContainText('Kit');
      if (role === 'attack') await expect(page.locator('#stance')).toContainText('Case');
      await page.clock.fastForward(250);
      await capture(page, testInfo, 'field');
      await page.keyboard.down('Tab');
      await page.clock.fastForward(100);
      await expect(page.locator('#board tbody tr')).toHaveCount(10);
      await expect(page.locator('#board')).toContainText(
        role === 'rescue' ? 'Hostage Rescue' : 'Bomb Defusal',
      );
      await page.keyboard.up('Tab');
      const duck = role === 'rescue' ? 'c' : 'Control';
      await page.keyboard.down(duck);
      await page.clock.fastForward(200);
      await expect(page.locator('#stance')).toContainText('Crouched');
      await page.keyboard.up(duck);
      await page.keyboard.down('Shift');
      await page.keyboard.down('w');
      await page.clock.fastForward(320);
      await expect(page.locator('#stance')).toContainText('Sprinting');
      await page.keyboard.up('w');
      await page.keyboard.up('Shift');
      await page.clock.fastForward(240);
      await expect(page.locator('#stance')).not.toContainText(/Sprinting|Crouched/);
      await page.mouse.down({ button: 'right' });
      await page.clock.fastForward(150);
      await expect(page.locator('#cross')).toHaveCSS('opacity', '0');
      await page.mouse.up({ button: 'right' });
      await page.keyboard.down('Space');
      await page.clock.fastForward(180);
      await page.keyboard.up('Space');
      await expect(page.locator('#mag')).toHaveText('28');
      await page.keyboard.press('2');
      await page.clock.fastForward(340);
      await expect(page.locator('#weapon')).toHaveText('Service Pistol');
      await page.keyboard.press('1');
      await page.clock.fastForward(340);
      await expect(page.locator('#weapon')).toHaveText('Compact SMG');
      await expect(page.locator('#mag')).toHaveText('28');
      if (role === 'attack') {
        await page.keyboard.press('Space');
        await page.clock.fastForward(120);
        await expect(page.locator('#mag')).toHaveText('27');
        await page.keyboard.press('r');
        await page.clock.fastForward(1000);
        await expect(page.locator('#prompt')).toHaveText('Reloading');
        await page.clock.fastForward(950);
        await expect(page.locator('#mag')).toHaveText('30');
        await expect(page.locator('#reserve')).toContainText('87');
      }
      await checkFrame(page);
      await page.keyboard.press('p');
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await expect(page.locator('#settings .keys')).toBeVisible();
      await page.getByText('Done').click();
      await page.getByText('Resume').click();
      await page.clock.fastForward(200);
      await expect(page.locator('#hud')).toBeVisible();
      await page.keyboard.press('p');
      await page.getByRole('button', { name: 'Leave match' }).click();
      await page.getByRole('button', { name: 'Leave', exact: true }).click();
      await expect(page.locator('#lobby')).toBeVisible();
      await expect(page.locator('.shop')).toHaveCount(0);
      await page.locator('#profile').click();
      await expect(page.locator('#career')).toContainText('Complete a match');
    });
  }
}

test('bots complete a match through round timers and the result survives a reload', async ({
  page,
}, testInfo) => {
  test.setTimeout(600000);
  await page.setViewportSize({ width: 640, height: 400 });
  await deploy(page, 0, 'defend');
  // Each frame still advances all sixty simulation ticks and draws the
  // actual world. Bound the run by the maximum duration of seven rounds.
  for (let i = 0; i < 7 * (20 + 105 + 40 + 5); i++) {
    await page.clock.fastForward(1000);
    if (await page.locator('#round.over').count()) break;
  }
  await expect(page.getByRole('button', { name: 'Play again' })).toBeInViewport({ ratio: 1 });
  await checkFrame(page);
  await capture(page, testInfo, 'result');
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.reload();
  await page.locator('#profile').click();
  await expect(page.locator('.history')).toHaveCount(1);
  await expect(page.locator('.history')).toContainText('Blackridge');
  await expect(page.locator('.history')).toContainText('Bomb Defusal · defend');
  await capture(page, testInfo, 'career');
});
