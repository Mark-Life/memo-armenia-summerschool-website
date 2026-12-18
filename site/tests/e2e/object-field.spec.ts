import { expect, test } from '@playwright/test';
import { base, expectNoHorizontalScroll, projectPaths } from './helpers.ts';

test('the object field places every object as a separate link that resolves', async ({ page, request }) => {
  await page.goto(base);
  const field = page.locator('.object-field[data-ready="true"]');
  await expect(field).toBeVisible();
  const objects = field.locator('a[data-testid="field-object"]');
  const count = await objects.count();
  expect(count).toBeGreaterThan(0);

  const boxes = await objects.evaluateAll((links) => links.map((link) => {
    const style = (link as HTMLElement).style;
    return { x: parseFloat(style.left), y: parseFloat(style.top), width: parseFloat(style.width), height: parseFloat(style.height) };
  }));
  for (const [index, box] of boxes.entries()) {
    expect(box.width).toBeGreaterThanOrEqual(48);
    expect(box.height).toBeGreaterThanOrEqual(48);
    for (const other of boxes.slice(index + 1)) {
      const overlap = box.x < other.x + other.width && box.x + box.width > other.x && box.y < other.y + other.height && box.y + box.height > other.y;
      expect(overlap, 'protected targets overlap').toBe(false);
    }
  }

  const hrefs = await objects.evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).getAttribute('href') ?? ''));
  for (const href of new Set(hrefs)) {
    expect(href.startsWith(`${base}found/`)).toBe(true);
    expect((await request.get(href)).status(), href).toBe(200);
  }
  await expectNoHorizontalScroll(page);
});

test('a hovered object keeps its hover with the pointer near its bottom edge (the lift moves the picture, not the link)', async ({ page }, info) => {
  test.skip(Boolean(info.project.use.hasTouch), 'needs a mouse');
  await page.goto(base);
  const card = page.locator('.object-field[data-ready="true"] a[data-testid="field-object"]').first();
  await card.scrollIntoViewIfNeeded();
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 3);
  const states: boolean[] = [];
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(60);
    states.push(await card.evaluate((el) => el.matches(':hover')));
  }
  expect(states.every(Boolean), `hover states ${states}`).toBe(true);
  expect((await card.boundingBox())!.y).toBeCloseTo(box.y, 0);
});

test('every object has one text: the card a pointer shows on LOST, and the line under its cut-out on its project page', async ({ page }, info) => {
  await page.goto(base);
  const cards = page.locator('.object-field[data-ready="true"] a[data-testid="field-object"]');
  await expect(cards.first()).toBeVisible();
  // Each card's text is the object's label, the start of the link's name (one object, one text: Alex, 2026-12-10).
  const texts = await cards.evaluateAll((links) => links.map((link) => ({
    card: link.querySelector('.object-story')?.textContent?.trim() ?? '',
    name: link.querySelector('.visually-hidden')?.textContent?.trim() ?? '',
  })));
  expect(texts.length).toBeGreaterThan(0);
  for (const { card, name } of texts) {
    expect(card).not.toBe('');
    expect(name.startsWith(`${card}, `), `${name} / ${card}`).toBe(true);
  }
  if (!info.project.use.hasTouch) {
    const card = cards.first();
    await card.scrollIntoViewIfNeeded();
    await card.hover();
    await expect(card.locator('.object-story')).toBeVisible();
  }
  const [path] = await projectPaths(page);
  await page.goto(path);
  const object = page.locator('.project-object').first();
  await expect(object.locator('.project-object-name')).not.toBeEmpty();
  await expect(object.locator('p')).toHaveCount(0);
});

test('object → project → Back returns to the field', async ({ page }) => {
  await page.goto(base);
  const first = page.locator('.object-field[data-ready="true"] a[data-testid="field-object"]').first();
  await expect(first).toBeVisible();
  const before = await page.locator('.object-field a[data-testid="field-object"]').evaluateAll((links) => links.map((link) => ({
    id: link.id, style: link.getAttribute('style'),
  })));
  const href = await first.getAttribute('href');
  await first.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator('.project-head h1')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${base}$`));
  await expect(page.locator('.object-field[data-ready="true"] a[data-testid="field-object"]').first()).toBeVisible();
  expect(await page.locator('.object-field a[data-testid="field-object"]').evaluateAll((links) => links.map((link) => ({
    id: link.id, style: link.getAttribute('style'),
  })))).toEqual(before);
});

test('resizing preserves field order and focus, and returning to a width restores its geometry', async ({ page }) => {
  await page.goto(base);
  const field = page.locator('.object-field[data-ready="true"]');
  await expect(field).toBeVisible();
  const first = field.locator('a[data-testid="field-object"]').first();
  await first.focus();
  const before = await field.locator('a[data-testid="field-object"]').evaluateAll((links) => links.map((link) => ({
    id: link.id, style: link.getAttribute('style'),
  })));
  const viewport = page.viewportSize()!;
  const initialColumns = await field.getAttribute('data-layout-columns');
  // Cross a density boundary in both test projects, so this requires an actual layout update.
  await page.setViewportSize({ width: viewport.width < 768 ? 1024 : 390, height: viewport.height });
  await expect(field).not.toHaveAttribute('data-layout-columns', initialColumns!);
  await expect(first).toBeFocused();
  expect(await field.locator('a[data-testid="field-object"]').evaluateAll((links) => links.map((link) => link.id)))
    .toEqual(before.map(({ id }) => id));
  await page.setViewportSize(viewport);
  await expect(field).toHaveAttribute('data-layout-columns', initialColumns!);
  await expect(first).toBeFocused();
  expect(await field.locator('a[data-testid="field-object"]').evaluateAll((links) => links.map((link) => ({
    id: link.id, style: link.getAttribute('style'),
  })))).toEqual(before);
});

test('the server-rendered object field keeps usable project links without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  try {
    const page = await context.newPage();
    await page.goto(base);
    const image = page.locator('.object-field img').first();
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
    const first = page.locator('.object-field a[data-testid="field-object"]').first();
    await expect(first).toBeVisible();
    const href = await first.getAttribute('href');
    expect(href).toMatch(new RegExp(`^${base}found/`));
    await first.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator('.project-head h1')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('without JavaScript a phone reaches every object of the server layout', async ({ browser, baseURL }) => {
  // The server lays the field out for 1024px; on a narrower screen the cards wrap instead of running past its edge.
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL, viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });
  try {
    const page = await context.newPage();
    await page.goto(base);
    const links = page.locator('.object-field a[data-testid="field-object"]');
    expect(await links.count()).toBeGreaterThan(0);
    const viewport = await page.evaluate(() => document.documentElement.clientWidth);
    const outside = await links.evaluateAll((cards, width) => cards.flatMap((card) => {
      const box = card.getBoundingClientRect();
      return box.left >= 0 && box.right <= width && box.width >= 48 && box.height >= 48 ? [] : [card.id];
    }), viewport);
    expect(outside, 'links outside the screen or too small').toEqual([]);
    await expectNoHorizontalScroll(page);
  } finally {
    await context.close();
  }
});

test('the field requests no cut-out of the server layout before placing it, and shows that layout if its script fails', async ({ page }) => {
  const loaded = () => page.locator('.object-field img').evaluateAll((images) => images.filter((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0).length);
  // The field script held back (routing also bypasses the cache): the page lays out before the field is placed.
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/ObjectField.*\.js$/, async (route) => { await held; await route.continue(); });
  const early: string[] = [];
  page.on('request', (request) => { if (request.resourceType() === 'image') early.push(request.url()); });
  await page.goto(base, { waitUntil: 'commit' });
  await expect(page.locator('.object-field img').first()).toBeAttached();
  await page.waitForTimeout(1000);
  const before = [...early];
  release();
  await expect(page.locator('.object-field[data-ready="true"]')).toBeVisible();
  const cutouts = await page.locator('.object-field :is(img, source)').evaluateAll((elements) => elements.flatMap((element) => [
    element.getAttribute('src') ?? '', ...(element.getAttribute('srcset') ?? '').split(',').map((part) => part.trim().split(/\s+/)[0]),
  ].filter(Boolean).map((url) => new URL(url, location.href).href)));
  expect(before.filter((url) => cutouts.includes(url))).toEqual([]);

  await page.unroute(/ObjectField.*\.js$/);
  await page.route(/ObjectField.*\.js$/, (route) => route.abort());
  await page.goto(base);
  await expect(page.locator('.object-field')).toHaveAttribute('data-ready', 'false');
  await page.locator('.object-field').scrollIntoViewIfNeeded();
  await expect.poll(loaded, { timeout: 6000 }).toBeGreaterThan(0);
  await expect(page.locator('.object-field')).toHaveCSS('opacity', '1');
});

test('a project links its cut-outs back to the field', async ({ page }) => {
  const [path] = await projectPaths(page);
  await page.goto(path);
  const link = page.locator('.project-objects a').first();
  const target = (await link.getAttribute('href')) ?? '';
  expect(target).toMatch(new RegExp(`^${base}#object-o\\d+$`));
  await link.click();
  const id = target.split('#')[1];
  await expect(page.locator(`[id="${id}"]`)).toBeFocused();
  // Top to bottom: sideways, a cut-out's transparent padding may run past the screen's edge.
  await expect.poll(() => page.locator(`[id="${id}"] img`).evaluate((image) => {
    const box = image.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= window.innerHeight;
  })).toBe(true);
});

test('every processed image offers AVIF first, with WebP at the same widths as the fallback', async ({ page }) => {
  const [project] = await projectPaths(page);
  for (const path of [base, `${base}found/`, project]) {
    await page.goto(path);
    const images = await page.locator('img[src*="/_astro/"]').evaluateAll((elements) => elements.map((element) => {
      const image = element as HTMLImageElement;
      const source = image.parentElement?.matches('picture') ? image.parentElement.querySelector('source') : null;
      const candidates = (srcset: string | null | undefined) => (srcset ?? '').split(',').map((candidate) => candidate.trim().split(/\s+/));
      return {
        src: image.getAttribute('src') ?? '',
        webp: candidates(image.getAttribute('srcset') ?? image.getAttribute('src')),
        avif: candidates(source?.getAttribute('srcset')),
        type: source?.getAttribute('type'),
        sizes: [image.getAttribute('sizes'), source?.getAttribute('sizes')],
      };
    }));
    expect(images.length, path).toBeGreaterThan(0);
    for (const image of images) {
      expect(image.type, image.src).toBe('image/avif');
      expect(image.webp.every(([url]) => url.endsWith('.webp')), image.src).toBe(true);
      expect(image.avif.every(([url]) => url.endsWith('.avif')), image.src).toBe(true);
      expect(image.avif.map(([, width]) => width), image.src).toEqual(image.webp.map(([, width]) => width));
      expect(image.sizes[1], image.src).toBe(image.sizes[0]);
    }
  }
});

test('a browser without AVIF fetches only WebP', async ({ browser, baseURL }) => {
  const formats = async (disableAvif: boolean) => {
    const context = await browser.newContext({ baseURL });
    try {
      const page = await context.newPage();
      if (disableAvif) await (await context.newCDPSession(page)).send('Emulation.setDisabledImageTypes', { imageTypes: ['avif'] });
      const fetched = new Set<string>();
      page.on('request', (request) => {
        const match = new URL(request.url()).pathname.match(/\/_astro\/.*\.(avif|webp)$/);
        if (match) fetched.add(match[1]);
      });
      await page.goto(base);
      await expect(page.locator('.object-field[data-ready="true"]')).toBeVisible();
      await page.waitForLoadState('networkidle');
      return [...fetched];
    } finally {
      await context.close();
    }
  };
  expect(await formats(false)).toEqual(['avif']);
  expect(await formats(true)).toEqual(['webp']);
});
