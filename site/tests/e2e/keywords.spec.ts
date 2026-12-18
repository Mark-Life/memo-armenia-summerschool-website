import { expect, test } from '@playwright/test';
import { base, boxOf, expectNoHorizontalScroll, manyKeywords, railPositions, railShift, withManyKeywords } from './helpers.ts';

test('home keywords: the rails replace the list on screen and keep it for screen readers', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base);
  const stage = page.locator('.kw-stage.kw-rails');
  await expect(stage).toBeVisible();
  await expect(stage).toHaveAttribute('aria-hidden', 'true');
  expect(await page.locator('.home-keywords li').count()).toBeGreaterThan(1);
  await expect(page.locator('.home-keywords')).toHaveClass(/visually-hidden/);
  await expect(stage.locator('.kw-rail').first()).toBeVisible();
  // Nothing below the stage moves once it stands: its height stays the same while the rows slide.
  const height = (await stage.boundingBox())!.height;
  await page.evaluate(() => window.scrollTo(0, 300));
  await page.waitForTimeout(1500);
  expect((await stage.boundingBox())!.height).toBe(height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('home keywords: rails are the only display, with no switch and no other option behind the address', async ({ page }) => {
  await page.goto(`${base}?keywords=overheard-2`);
  await expect(page.locator('.kw-stage')).toHaveCount(1);
  await expect(page.locator('.kw-stage.kw-rails')).toBeVisible();
  await expect(page.locator('.kw-switch')).toHaveCount(0);
  // The keyboard goes from the skip link straight to the menu.
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('.title-menu a').first()).toBeFocused();
});

for (const timeline of [true, false]) test(`home keywords: every rail goes the same way as the page scrolls, and a drag moves them together (${timeline ? 'scroll timeline' : 'scripted, without a scroll timeline'})`, async ({ page }) => {
  // A visitor who has moved the rails before gets no demonstration, so here only the test moves them.
  await page.addInitScript(() => window.localStorage.setItem('kw-rails-hinted', '1'));
  if (!timeline) {
    await page.addInitScript(() => {
      const supports = CSS.supports.bind(CSS);
      CSS.supports = ((...args: [string]) => (/animation-timeline/.test(args.join(' ')) ? false : supports(...args))) as typeof CSS.supports;
    });
  }
  await page.goto(base);
  await expect(page.locator('.kw-stage.kw-rails[data-scroll-timeline]')).toHaveCount(timeline ? 1 : 0);
  const stage = page.locator('.kw-stage.kw-rails');
  await expect(stage.locator('.kw-rail-track').first()).toBeVisible();
  const start = await railPositions(page);
  expect(start.x.length).toBeGreaterThan(0);

  await page.evaluate(() => window.scrollTo(0, 200));
  await expect.poll(async () => railShift(start, await railPositions(page))[0]).toBeGreaterThan(1);
  const scrolled = await railPositions(page);
  // To the left, a quarter to a third of the scroll: never a row against its neighbour.
  for (const shift of railShift(start, scrolled)) {
    expect(shift).toBeGreaterThanOrEqual(200 * 0.25);
    expect(shift).toBeLessThanOrEqual(200 * 0.35);
  }

  const box = (await stage.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 90, y, { steps: 6 });
  await expect(stage).toHaveAttribute('data-dragging', '');
  await page.mouse.up();
  await expect(stage).not.toHaveAttribute('data-dragging', '');
  for (const shift of railShift(scrolled, await railPositions(page))) expect(Math.abs(shift - 90)).toBeLessThan(1);
});

test('home keywords: a row that comes round to the start of its words goes on without a jump', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('kw-rails-hinted', '1'));
  await page.goto(base);
  const stage = page.locator('.kw-stage.kw-rails');
  await expect(stage.locator('.kw-rail-track').first()).toBeVisible();
  /** Where the first row's character at this place in its text stands on the screen. */
  const charLeft = (index: number) => page.evaluate((index) => {
    const walker = document.createTreeWalker(document.querySelector('.kw-rails .kw-rail-track')!, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      if (index < node.length) {
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        return range.getBoundingClientRect().left;
      }
      index -= node.length;
    }
    throw new Error('past the end');
  }, index);
  const length = await page.evaluate(() => [...document.querySelectorAll('.home-keywords li')].reduce((sum, item) => sum + `${item.textContent!.trim()} · `.length, 0));
  // The first row starts at the start of its words, so a drag of 5px to the right brings it round to them: the words'
  // second time through now stands 5px right of where the first stood.
  const before = await charLeft(0);
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 5, box.y + 10, { steps: 2 });
  await page.mouse.up();
  expect(Math.abs((await charLeft(length)) - before - 5)).toBeLessThan(0.5);
});

test('home keywords: the rails are a step below the lead, with more rows on a narrow screen and two on a short one', async ({ page, isMobile }) => {
  await withManyKeywords(page);
  await page.goto(base);
  const rails = page.locator('.kw-rails .kw-rail');
  // A laptop of 1440×900 has five rows; a phone seven, or six if its screen is shorter than 800 px (this test's phone
  // reports the screen of the desktop it runs on).
  const phoneRows = await page.evaluate(() => (window.screen.height >= 800 ? 7 : 6));
  await expect(rails).toHaveCount(isMobile ? phoneRows : 5);
  // Each row starts elsewhere in the list, so the rows show different words.
  const starts = (await railPositions(page)).x.map((x) => Math.round(x));
  expect(new Set(starts).size).toBe(starts.length);
  // A step below the lead at every width, so they draw less of the eye (Konradova, Alex, 2026-12-16): between two
  // thirds and nine tenths of its size, never larger.
  for (const [width, height] of [[390, 664], [768, 1024], [900, 600], [1024, 768], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    const type = await page.evaluate(() => ({
      rail: parseFloat(getComputedStyle(document.querySelector('.kw-rail')!).fontSize),
      lead: parseFloat(getComputedStyle(document.querySelector('.home-lead')!).fontSize),
    }));
    expect(type.rail / type.lead, `${width}×${height}`).toBeGreaterThanOrEqual(2 / 3);
    expect(type.rail / type.lead, `${width}×${height}`).toBeLessThanOrEqual(0.9);
  }

  // A laptop screen of 1440×900 zoomed to 200%: two rows, and the instruction ends above the floating language switch.
  await page.setViewportSize({ width: 720, height: 450 });
  await expect(rails).toHaveCount(2);
  const instruction = await boxOf(page, '.field-instruction');
  expect(instruction.bottom).toBeLessThanOrEqual((await boxOf(page, '.lang-switch')).top);
  await expectNoHorizontalScroll(page);
});

test('home keywords: seven rows on a phone, five on a tablet or a laptop, four on a large desktop, three on an ultrawide', async ({ browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'sets its own screens');
  const screens = [[390, 844, 7], [360, 740, 6], [768, 1024, 5], [1280, 720, 5], [1440, 900, 5], [1920, 1080, 4], [2560, 1080, 3], [3440, 1440, 3]] as const;
  for (const [width, height, rows] of screens) {
    const context = await browser.newContext({ baseURL, viewport: { width, height }, screen: { width, height } });
    const page = await context.newPage();
    await withManyKeywords(page);
    await page.goto(base);
    await expect(page.locator('.kw-rails .kw-rail'), `${width}×${height}`).toHaveCount(rows);
    // However many rows, the instruction stays on the first screen, above the floating language switch.
    expect((await boxOf(page, '.field-instruction')).bottom, `${width}×${height}`).toBeLessThanOrEqual((await boxOf(page, '.lang-switch')).top);
    await context.close();
  }
});

test('home keywords: a finger that swipes the rails throws them, and they coast on and come to a stop', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs a touch screen');
  await page.addInitScript(() => window.localStorage.setItem('kw-rails-hinted', '1'));
  await withManyKeywords(page);
  await page.goto(base);
  const stage = page.locator('.kw-stage.kw-rails');
  await expect(stage.locator('.kw-rail-track').first()).toBeVisible();
  const box = (await stage.boundingBox())!;
  const [x, y] = [Math.round(box.x + box.width * 0.8), Math.round(box.y + box.height / 2)];
  const start = await railPositions(page);
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  // The finger lifts right after its last move: one that rests first (over a tenth of a second) throws nothing.
  for (let step = 1; step <= 6; step += 1) {
    if (step > 1) await page.waitForTimeout(16);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - step * 25, y }] });
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const lifted = railShift(start, await railPositions(page));
  // The rows went with the finger, all together, and keep going the same way after it lifts.
  expect(lifted[0]).toBeGreaterThan(100);
  await expect.poll(async () => railShift(start, await railPositions(page))[0]).toBeGreaterThan(lifted[0] + 100);
  // Then they slow to a stop, still together.
  await page.waitForTimeout(2500);
  const stopped = await railPositions(page);
  await page.waitForTimeout(300);
  expect((await railPositions(page)).x).toEqual(stopped.x);
  const shifts = railShift(start, stopped);
  expect(new Set(shifts.map((shift) => Math.round(shift))).size).toBe(1);
});

test('home keywords: reduced motion leaves still, readable words', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(base);
  await expect(page.locator('.home-keywords li').first()).toBeVisible();
  await expect(page.locator('.kw-stage')).toHaveCount(0);
  // The wrapped list is centred and balanced, like the lead above it and the instruction below.
  await expect(page.locator('.home-keywords')).toHaveCSS('text-align', 'center');
  expect(await page.locator('.home-keywords').evaluate((list) => getComputedStyle(list).textWrapStyle ?? getComputedStyle(list).textWrap)).toBe('balance');
  // A step below the lead, as the rails are.
  expect(parseFloat(await page.locator('.home-keywords').evaluate((list) => getComputedStyle(list).fontSize)))
    .toBeLessThan(parseFloat(await page.locator('.home-lead').evaluate((lead) => getComputedStyle(lead).fontSize)));
});

test('home keywords: in the wrapped list a phrase never breaks across lines, and its dot stays with it', async ({ page }) => {
  // The list as it shows with reduced motion, and without JavaScript.
  await withManyKeywords(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(base);
  const list = page.locator('.home-keywords');
  await expect(list.locator('li').first()).toBeVisible();
  const read = await list.evaluate((node) => {
    const line = parseFloat(getComputedStyle(node).lineHeight);
    const items = [...node.children].map((item) => ({ text: item.textContent, box: item.getBoundingClientRect() }));
    return {
      lines: Math.round(node.getBoundingClientRect().height / line),
      // A phrase wider than the screen by itself may wrap inside its own box.
      broken: items.filter((item) => item.box.height > line * 1.5 && item.box.width < node.clientWidth - 1).map((item) => item.text),
      dots: [...node.children].slice(0, -1).filter((item) => getComputedStyle(item, '::after').content.includes('·')).length,
    };
  });
  expect(read.lines).toBeGreaterThan(1);
  expect(read.broken).toEqual([]);
  // The dot is part of the item's own box, so it cannot start a line.
  expect(read.dots).toBe(manyKeywords.length - 1);
  await expect(list.locator('li').first()).toHaveCSS('display', 'inline-block');
  await expectNoHorizontalScroll(page);
});
