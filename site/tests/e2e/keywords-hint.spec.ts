import { expect, test } from '@playwright/test';
import { base, expectMarkBetweenRows, listening, railPositions, railShift, railsHint, recordListenerSignals, withManyKeywords } from './helpers.ts';

test('home keywords: with a mouse, the drag hint plays when the pointer first rests over the rails, once per browser', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a mouse');
  await withManyKeywords(page);
  await recordListenerSignals(page);
  await page.goto(base);
  const stage = page.locator('.kw-stage.kw-rails');
  const hint = railsHint(page);
  await expect(stage.locator('.kw-rail-track').first()).toBeVisible();
  const start = await railPositions(page);
  const height = (await stage.boundingBox())!.height;
  // Nothing plays by itself while the visitor reads the title.
  await page.waitForTimeout(2600);
  expect(await hint.opacity()).toBe(0);
  expect((await railPositions(page)).x).toEqual(start.x);
  expect(await hint.remembered()).toBeNull();

  expect((await listening(page)).left).toBeGreaterThan(0);

  // The pointer comes to rest over the rows: the mark comes up beside it, takes the rows to the left and goes.
  const box = (await stage.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y, { steps: 4 });
  await expect.poll(hint.opacity, { timeout: 3000 }).toBeGreaterThan(0.6);
  // Remembered once shown, not only once the visitor drags, and nothing waits for another moment to show it.
  expect(await hint.remembered()).toBe('1');
  expect((await listening(page)).left).toBe(0);
  // Small and quiet: between two rows, over no letter, and it starts to the left of the pointer.
  const mark = await expectMarkBetweenRows(hint);
  expect(mark.right).toBeLessThan(x);
  await expect.poll(hint.opacity, { timeout: 4000 }).toBe(0);
  const shown = railShift(start, await railPositions(page));
  for (const shift of shown) expect(shift).toBeGreaterThan(40);
  expect(new Set(shown.map((shift) => Math.round(shift))).size).toBe(1);
  expect((await stage.boundingBox())!.height).toBe(height);

  // The next visit has no demonstration, wherever the pointer rests.
  await page.reload();
  await expect(stage.locator('.kw-rail-track').first()).toBeVisible();
  const again = await railPositions(page);
  await page.mouse.move(x + 40, y, { steps: 4 });
  await page.waitForTimeout(1500);
  expect(await hint.opacity()).toBe(0);
  expect((await railPositions(page)).x).toEqual(again.x);
});

test('home keywords: with a mouse, the drag hint also plays the first time a scroll stops with the rails on screen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a mouse');
  await withManyKeywords(page);
  await page.goto(base);
  const stage = page.locator('.kw-stage.kw-rails');
  const hint = railsHint(page);
  await expect(stage.locator('.kw-rail-track').first()).toBeVisible();
  // The pointer never comes near the rows. A scroll that stops with the rows out of sight shows nothing.
  await page.mouse.move(8, 8);
  await page.mouse.wheel(0, 1600);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(900);
  await page.waitForTimeout(900);
  expect(await hint.opacity()).toBe(0);
  expect(await hint.remembered()).toBeNull();

  // Back up, and the scroll stops with all the rows on screen: the mark plays, between two rows.
  await page.mouse.wheel(0, -1600);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  const start = await railPositions(page);
  await expect.poll(hint.opacity, { timeout: 3000 }).toBeGreaterThan(0.6);
  expect(await hint.remembered()).toBe('1');
  await expectMarkBetweenRows(hint);
  await expect.poll(hint.opacity, { timeout: 4000 }).toBe(0);
  for (const shift of railShift(start, await railPositions(page))) expect(shift).toBeGreaterThan(40);

  // Once per browser in all: neither a scroll nor a resting pointer shows it again.
  await page.reload();
  await expect(stage.locator('.kw-rail-track').first()).toBeVisible();
  await page.mouse.wheel(0, 60);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(60);
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.waitForTimeout(1500);
  expect(await hint.opacity()).toBe(0);
});

test('home keywords: a visitor who has dragged the rails gets no drag hint', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a mouse');
  await page.goto(base);
  const stage = page.locator('.kw-stage.kw-rails');
  const hint = railsHint(page);
  await expect(stage.locator('.kw-rail-track').first()).toBeVisible();
  const box = (await stage.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y, { steps: 4 });
  await page.mouse.up();
  expect(await hint.remembered()).toBe('1');
  const after = await railPositions(page);
  await page.mouse.move(x + 60, y, { steps: 3 });
  await page.waitForTimeout(1500);
  expect(await hint.opacity()).toBe(0);
  expect((await railPositions(page)).x).toEqual(after.x);
});

test('home keywords: on a touch screen, the drag hint plays once the rails have stood on screen for two seconds, once per browser', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs a touch screen');
  await withManyKeywords(page);
  await recordListenerSignals(page);
  await page.goto(base);
  const stage = page.locator('.kw-stage.kw-rails');
  const hint = railsHint(page);
  await expect(stage.locator('.kw-rail-track').first()).toBeVisible();
  const start = await railPositions(page);
  // Not while the visitor reads the title.
  await page.waitForTimeout(1000);
  expect(await hint.opacity()).toBe(0);
  expect(await hint.remembered()).toBeNull();
  // Nor under a finger held still on the page, however long: the wait starts again when it lifts.
  const lead = (await page.locator('.home-lead').boundingBox())!;
  const finger = [{ x: Math.round(lead.x + lead.width / 2), y: Math.round(lead.y + lead.height / 2) }];
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: finger });
  await page.waitForTimeout(3000);
  expect(await hint.opacity()).toBe(0);
  expect(await hint.remembered()).toBeNull();
  expect((await listening(page)).left).toBeGreaterThan(0);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(1200);
  expect(await hint.opacity()).toBe(0);
  await expect.poll(hint.opacity, { timeout: 5000 }).toBeGreaterThan(0.6);
  expect(await hint.remembered()).toBe('1');
  // Between two rows, over no letter; and nothing waits for another moment to show it.
  await expectMarkBetweenRows(hint);
  expect((await listening(page)).left).toBe(0);
  await expect.poll(hint.opacity, { timeout: 4000 }).toBe(0);
  const shown = railShift(start, await railPositions(page));
  for (const shift of shown) expect(shift).toBeGreaterThan(40);
  expect(new Set(shown.map((shift) => Math.round(shift))).size).toBe(1);

  await page.reload();
  await expect(stage.locator('.kw-rail-track').first()).toBeVisible();
  const again = await railPositions(page);
  await page.waitForTimeout(3200);
  expect(await hint.opacity()).toBe(0);
  expect((await railPositions(page)).x).toEqual(again.x);
});
