import { test, expect } from '@playwright/test';

test('change settings, view the field guide, and persist the selected operation', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  await expect(page.locator('#maps button')).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: testInfo.outputPath('lobby.png') });
  await page.getByText('Specialist').click();
  await page.getByText('Sunfall').click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Graphics').selectOption('0');
  await page.getByText('Done').click();
  await page.getByText('Armory').click();
  await expect(page.locator('.kit')).toHaveCount(4);
  await page.getByRole('button', { name: 'Career' }).click();
  await expect(page.locator('#career')).toContainText('Complete a match');
  await page.reload();
  await expect(page.locator('#levels [aria-pressed=true]')).toHaveText('Specialist');
  await expect(page.locator('#maps [aria-pressed=true]')).toContainText('Sunfall');
  for (const [width, height] of [
    [640, 400],
    [800, 500],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.deploy')).toBeInViewport({ ratio: 1 });
  }
});

test('play through the round timers and save a completed match across a reload', async ({
  page,
}, testInfo) => {
  test.setTimeout(180000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 640, height: 400 });
  // Supply one second per animation frame after deployment. All bot decisions,
  // control handling, scoring and phase changes still run at the full 60 Hz.
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    let simulatedTime = 0;
    window.requestAnimationFrame = (callback) =>
      request((now) => {
        if (document.getElementById('game')?.hidden === false) {
          simulatedTime = Math.max(now, simulatedTime + 1000);
          callback(simulatedTime);
        } else callback(now);
      });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Graphics').selectOption('0');
  await page.getByText('Done').click();
  await page.getByText('Recruit').click();
  await page.locator('.deploy').click();
  await expect(page.locator('#round.over')).toBeVisible({ timeout: 155000 });
  await expect(page.getByRole('button', { name: 'Play again' })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath('result.png') });
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Career' }).click();
  await expect(page.locator('.history')).toHaveCount(1);
  await expect(page.locator('.history')).toContainText('Blackridge');
  expect(errors).toEqual([]);
});

for (const [index, name] of ['Blackridge', 'Port Ember', 'Sunfall'].entries()) {
  test(`play ${name}, buy equipment, fire, pause and return`, async ({ page }, testInfo) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.goto('/');
    await page.getByText(name).click();
    await page.locator('#levels button').nth(index).click();
    await page.getByText('Deploy', { exact: true }).click();
    await expect(page.locator('.shop')).toBeVisible({ timeout: 30000 });
    await page.locator('[data-buy=vektor]').click();
    await page.locator('[data-buy=armor]').click();
    await expect(page.locator('.shop-head b')).toHaveText('$0');
    await page.locator('[data-action=ready]').click();
    await expect(page.locator('#hud')).toBeVisible();
    await page.keyboard.down('w');
    await page.keyboard.down('Space');
    await expect(page.locator('#mag')).toHaveText(/^(2[0-5]|1\d|[0-9])$/, { timeout: 20000 });
    await page.keyboard.up('Space');
    await page.keyboard.up('w');
    await page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
    await page.keyboard.press('p');
    await expect(page.getByText('Paused')).toBeVisible();
    await page.getByText('Resume').click();
    await expect(page.locator('#modal')).not.toBeVisible();
    await page.keyboard.press('p');
    await page.getByRole('button', { name: 'Leave match' }).click();
    await page.getByRole('button', { name: 'Leave', exact: true }).click();
    await expect(page.locator('#lobby')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
