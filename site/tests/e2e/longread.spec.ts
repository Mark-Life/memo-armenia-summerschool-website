import { expect, test } from '@playwright/test';
import { base, longread, railed } from './helpers.ts';

test('every page carries a share card, and the longread is an article', async ({ page }) => {
  const meta = (property: string) => page.locator(`meta[property="${property}"]`);
  await page.goto(longread);
  await expect(meta('og:type')).toHaveAttribute('content', 'article');
  await expect(meta('og:title')).toHaveAttribute('content', 'Покр Айрум');
  await expect(meta('og:url')).toHaveAttribute('content', /^https:\/\/[^/]+\/memo-armenia-summerschool-website\/pokr-ayrum\/$/);
  await expect(meta('og:locale')).toHaveAttribute('content', 'ru_RU');
  await expect(meta('og:site_name')).toHaveAttribute('content', /Lost & Found/);
  await expect(meta('og:description')).toHaveAttribute('content', /.+/);
  await expect(meta('og:image')).toHaveCount(0);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary');

  await page.goto(base);
  await expect(meta('og:type')).toHaveAttribute('content', 'website');
  await expect(meta('og:url')).toHaveAttribute('content', /\/memo-armenia-summerschool-website\/$/);
  await page.goto(`${base}en/found/`);
  await expect(meta('og:locale')).toHaveAttribute('content', 'en_US');
  await expect(meta('og:url')).toHaveAttribute('content', /\/en\/found\/$/);
});

test('the contents list chapters and the topics of the chapter with stories, once per width', async ({ page }) => {
  await page.goto(longread);
  const details = page.locator('.longread-toc details');
  const rail = page.locator('.longread-rail');
  const list = railed(page) ? rail.locator('.toc-list') : details.locator('.toc-list');
  if (railed(page)) {
    await expect(rail).toBeVisible();
    await expect(details).toBeHidden();
    // In the margin the list has its name for a screen reader and no title on the page.
    await expect(rail.getByRole('navigation', { name: 'Содержание' })).toBeVisible();
    await expect(rail.getByText('Содержание')).toHaveCount(0);
  } else {
    await expect(rail).toBeHidden();
    await expect(details).not.toHaveAttribute('open', '');
    await details.locator('summary').click();
  }
  await expect(list.locator('a')).toHaveText([
    'Пример раздела',
    'Пример раздела с историями',
    'Пример первой истории',
    'Пример второй истории',
    'Пример раздела о команде',
  ]);
  // Every entry leads to a heading of the page.
  for (const href of await list.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''))) {
    await expect(page.locator(`[id="${href.slice(1)}"]`)).toHaveCount(1);
  }
  await list.locator('a', { hasText: 'Пример второй истории' }).click();
  await expect(page).toHaveURL(/#.+$/);
  await expect(page.locator('.section-head', { hasText: 'Пример второй истории' })).toBeInViewport();
  if (railed(page)) await expect(rail.locator('a[aria-current="location"]')).toHaveText('Пример второй истории');
});

test('the mark on the contents’ line ends on the link of the section being read', async ({ page }) => {
  test.skip(!railed(page), 'the contents stand beside the text from 960px');
  const rail = page.locator('.longread-rail');
  const current = rail.locator('a[aria-current="location"]');
  // The mark is a piece of the list's line: the link's left edge, 2px wide, as tall as the link.
  const onCurrent = async () => {
    await expect.poll(() => page.evaluate(() => {
      const mark = document.querySelector('.longread-rail .rail-marker')!.getBoundingClientRect();
      const link = document.querySelector('.longread-rail a[aria-current="location"]')?.getBoundingClientRect();
      if (!link) return 'no current link';
      const off = [mark.left - link.left, mark.top - link.top, mark.height - link.height, mark.width - 2];
      return off.every((distance) => Math.abs(distance) < 1) ? 'on the link' : `off by ${off.join(', ')}`;
    })).toBe('on the link');
    await expect(rail.locator('.rail-marker')).toHaveCSS('opacity', '1');
  };

  await page.goto(longread);
  // Above the first chapter nothing is being read, and the mark is not shown.
  await expect(current).toHaveCount(0);
  await expect(rail.locator('.rail-marker')).toHaveCSS('opacity', '0');

  await page.locator('.section-head', { hasText: 'Пример первой истории' }).evaluate((heading) => heading.scrollIntoView());
  await expect(current).toHaveText('Пример первой истории');
  await onCurrent();
  await rail.locator('a', { hasText: 'Пример раздела о команде' }).click();
  await expect(current).toHaveText('Пример раздела о команде');
  await onCurrent();
  await page.mouse.wheel(0, -100000);
  await expect(current).toHaveCount(0);
  await expect(rail.locator('.rail-marker')).toHaveCSS('opacity', '0');

  // Opened at a section, the mark is already there. A list that scrolls in its own box carries the mark with it.
  await page.setViewportSize({ width: 1024, height: 260 });
  const team = await rail.locator('a', { hasText: 'Пример раздела о команде' }).evaluate((link) => link.getAttribute('href')!.slice(1));
  // From another page: the address already ends in this section, so going to it here would reload, and a reload
  // restores the place the wheel had scrolled to instead of going to the section.
  await page.goto('about:blank');
  await page.goto(`${longread}#${team}`);
  await expect(current).toHaveText('Пример раздела о команде');
  await onCurrent();
  await expect(current).toBeInViewport();
  await rail.locator('nav').evaluate((nav) => { nav.scrollTop = 0; });
  await onCurrent();
});

test('after a long jump the contents mark the section being read', async ({ page }) => {
  test.skip(!railed(page), 'the contents stand beside the text from 960px');
  await page.goto(longread);
  // Once the page has settled, End or a scrollbar drag carries the headings past the upper third between two frames.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator('.longread-rail a[aria-current="location"]')).toHaveText('Пример раздела о команде');
});

test('a heading is plain text with no link mark, and keeps its id for the contents', async ({ page }) => {
  await page.goto(longread);
  const head = page.locator('.section-head', { hasText: 'Пример первой истории' });
  await expect(head.locator('h3')).toHaveText('Пример первой истории');
  await expect(head.locator('a')).toHaveCount(0);
  expect(await head.getAttribute('id')).toBeTruthy();
});

test('a story’s projects are rows that open their pages, and the page links back to the story', async ({ page }) => {
  await page.goto(longread);
  const strips = page.locator('.story-projects');
  await expect(strips).toHaveCount(3);
  const first = strips.first();
  // Each strip's name adds the story it stands under, and in a story with several strips the strip's first project,
  // so the landmarks tell them apart.
  await expect(first).toHaveAccessibleName('Из этой истории выросли Пример первой истории');
  await expect(strips.nth(1)).toHaveAccessibleName('Из этой истории выросли Пример второй истории Пример проекта 3 (օրինակ)');
  await expect(strips.nth(2)).toHaveAccessibleName('Из этой истории выросли Пример второй истории Пример проекта 1');
  // As the accessibility tree has them: one landmark per strip, no two named alike.
  const snapshot = await page.locator('main').ariaSnapshot();
  const landmarks = snapshot.split('\n').map((line) => line.trim()).filter((line) => line.startsWith('- complementary "Из этой истории выросли'));
  expect(landmarks).toHaveLength(3);
  expect(new Set(landmarks).size, 'every strip has a name of its own').toBe(3);
  await expect(first.locator('a.story-row')).toHaveCount(1);
  const row = first.locator('a.story-row').first();
  await expect(row.locator('.story-title')).toHaveText('Пример проекта 1');
  const box = await row.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(48);
  await row.click();
  await expect(page.locator('.project-head h1')).toHaveText('Пример проекта 1');

  const back = page.locator('.project-story-link a');
  await expect(back).toContainText('Эта работа выросла из истории „Пример первой истории“');
  await back.click();
  await expect(page).toHaveURL(new RegExp(`${longread}#.+$`));
  await expect(page.locator('.section-head', { hasText: 'Пример первой истории' })).toBeInViewport();
});

test('a story’s rows show each project’s cover, cropped square', async ({ page }) => {
  await page.goto(longread);
  const thumbs = page.locator('.story-projects .story-thumb');
  await expect(thumbs).toHaveCount(4);
  // Every fixture project has a photo, so no row falls back to its object.
  await expect(thumbs.locator('img.story-photo')).toHaveCount(4);
  await expect(thumbs.locator('.cutout')).toHaveCount(0);
  for (const thumb of await thumbs.all()) {
    await thumb.scrollIntoViewIfNeeded();
    const photo = thumb.locator('img.story-photo');
    await expect(photo).toHaveAttribute('alt', '');
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    // The file itself is square, so the crop is the build's, not the browser's.
    expect(await photo.evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight)).toBe(1);
    const box = await thumb.boundingBox();
    expect(Math.abs(box!.width - box!.height)).toBeLessThan(1);
    expect(box!.width).toBeGreaterThanOrEqual(64);
  }
});

test('the ways on lead to the objects and the projects, each over its pictures; no random-object link', async ({ page }) => {
  await page.goto(longread);
  const doors = page.locator('.doors .door-link');
  await expect(doors).toHaveCount(2);
  await expect(doors.nth(0)).toHaveAttribute('href', base);
  // The fixture has three projects whose single object is settled; the other two own two objects each.
  await expect(doors.nth(0).locator('.cutout img')).toHaveCount(3);
  await expect(doors.nth(1)).toHaveAttribute('href', `${base}found/`);
  await expect(doors.nth(0)).toHaveText('LOST');
  await expect(doors.nth(1)).toHaveText('FOUND');
  // The settled project's object stands in the row above, so its cover doesn't repeat here.
  const covers = doors.nth(1).locator('.door-cover img');
  expect(await covers.count()).toBeGreaterThan(0);
  await expect(page.locator('.doors a')).toHaveCount(2);
  await expect(page.locator('.doors a[href="#map"]')).toHaveCount(0);
  await expect(page.locator('#map')).toHaveCount(1);
  // The share row comes first, right where the text ends and the margin's share links fade.
  expect(await page.locator('.longread-end').evaluate((end) => end.nextElementSibling?.className)).toBe('ways-on');
});

test('the share row links to each network with this page’s address and copies the link', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`${longread}#map`);
  const row = page.locator('.longread-end .share-row');
  await expect(row).toHaveAccessibleName('Поделиться');
  const here = `${new URL(page.url()).origin}${longread}`;
  const hrefs = await row.locator('a[data-share-network]').evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href));
  expect(hrefs.map((href) => new URL(href).hostname)).toEqual(['t.me', 'wa.me', 'www.facebook.com', 'x.com']);
  for (const href of hrefs) expect(decodeURIComponent(href), href).toContain(here);
  for (const href of hrefs) expect(decodeURIComponent(href), href).not.toContain('#map');
  await expect(row.getByRole('link', { name: 'Поделиться в Telegram' })).toBeVisible();

  await row.getByRole('button', { name: 'Скопировать ссылку' }).click();
  await expect(row.getByRole('status')).toHaveText('Ссылка скопирована');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(here);
});

test('when the clipboard refuses, the share row shows the address to copy by hand', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => ({ writeText: () => Promise.reject(new Error('refused')) }), configurable: true });
  });
  await page.goto(longread);
  const row = page.locator('.longread-end .share-row');
  const field = row.locator('input.share-fallback');
  await expect(field).toBeHidden();
  await row.getByRole('button', { name: 'Скопировать ссылку' }).click();
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(`${new URL(page.url()).origin}${longread}`);
  await expect(row.getByRole('status')).toHaveText('Скопировать не получилось. Ссылка:');
});

test('Instagram gets the link by the share menu or the clipboard, never a share page', async ({ browser, baseURL }) => {
  // Without a share menu: the link is copied, the visitor is told to paste it, and Instagram opens in a new tab.
  const plain = await browser.newContext({ baseURL, permissions: ['clipboard-read', 'clipboard-write'] });
  try {
    await plain.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true }); });
    await plain.route(/instagram\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>stub</p>' }));
    const page = await plain.newPage();
    await page.goto(longread);
    const row = page.locator('.longread-end .share-row');
    await expect(row.locator('[data-share-native]')).toBeHidden();
    const instagram = row.locator('a[data-share-instagram]');
    await expect(instagram).toHaveAccessibleName('Скопировать ссылку и открыть Instagram, чтобы вставить её там');
    const [popup] = await Promise.all([page.waitForEvent('popup'), instagram.click()]);
    expect(new URL(popup.url()).hostname).toBe('www.instagram.com');
    await expect(row.getByRole('status')).toHaveText('Ссылка скопирована, вставьте её в Instagram');
    await page.bringToFront();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${new URL(page.url()).origin}${longread}`);
  } finally {
    await plain.close();
  }

  const stubShare = () => {
    const shared: unknown[] = [];
    Object.assign(window, { shared });
    Object.defineProperty(Navigator.prototype, 'share', { value: async (data: unknown) => { shared.push(data); }, configurable: true });
  };

  // A desktop share menu has no Instagram in it, so with a mouse Instagram still copies the link.
  const desktop = await browser.newContext({ baseURL, hasTouch: false, isMobile: false, viewport: { width: 1440, height: 900 } });
  try {
    await desktop.addInitScript(stubShare);
    const page = await desktop.newPage();
    await page.goto(longread);
    const row = page.locator('.longread-end .share-row');
    await expect(row.getByRole('button', { name: 'Поделиться…' })).toBeVisible();
    await expect(row.locator('a[data-share-instagram]')).toHaveAccessibleName('Скопировать ссылку и открыть Instagram, чтобы вставить её там');
  } finally {
    await desktop.close();
  }

  // On a phone with a share menu: both the first button and Instagram open it, and nothing else happens.
  const sharing = await browser.newContext({ baseURL, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  try {
    await sharing.addInitScript(stubShare);
    const page = await sharing.newPage();
    await page.goto(longread);
    const row = page.locator('.longread-end .share-row');
    await row.getByRole('button', { name: 'Поделиться…' }).click();
    const instagram = row.locator('a[data-share-instagram]');
    await expect(instagram).toHaveAccessibleName('Поделиться в Instagram через меню «Поделиться»');
    await instagram.click();
    const shared = await page.evaluate(() => (window as unknown as { shared: { url: string }[] }).shared);
    expect(shared.map(({ url }) => url)).toEqual([page.url(), page.url()]);
    expect(page.context().pages()).toHaveLength(1);
  } finally {
    await sharing.close();
  }
});

test('without JavaScript the contents, the share links and the ways on still work', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    await page.goto(longread);
    await page.locator('.longread-toc summary').click();
    await expect(page.locator('.longread-toc .toc-list a').first()).toBeVisible();
    const row = page.locator('.longread-end .share-row');
    const telegram = await row.locator('a[data-share-network="telegram"]').getAttribute('href');
    expect(decodeURIComponent(telegram ?? '')).toMatch(/https:\/\/[^/]+\/memo-armenia-summerschool-website\/pokr-ayrum\//);
    await expect(row.locator('a[data-share-instagram]')).toBeHidden();
  } finally {
    await context.close();
  }
});

test('on an iPad mini on its side the contents stand beside the text, clear of it, and the text keeps one left edge', async ({ browser }) => {
  // Landscape iPad mini with Safari's tab sidebar open leaves about 1063px.
  const context = await browser.newContext({ viewport: { width: 1063, height: 744 }, hasTouch: false, isMobile: false });
  const page = await context.newPage();
  await page.goto(longread);
  const rail = page.locator('.longread-rail');
  await expect(rail).toBeVisible();
  await expect(page.locator('.longread-toc details')).toBeHidden();
  const railBox = (await rail.locator('nav').boundingBox())!;
  const textBox = (await page.locator('.longread-body').boundingBox())!;
  const endBox = (await page.locator('.longread-end').boundingBox())!;
  expect(railBox.x).toBeGreaterThanOrEqual(0);
  expect(railBox.width).toBeGreaterThanOrEqual(170);
  expect(textBox.x - (railBox.x + railBox.width)).toBeGreaterThanOrEqual(32);
  expect(textBox.x + textBox.width).toBeLessThanOrEqual(1063 - 16);
  expect(Math.abs(endBox.x - textBox.x)).toBeLessThan(1);
  // Once the page has scrolled past the top of the rail, the share links hold the bottom of the screen.
  await rail.evaluate((element) => window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY + 200));
  await expect.poll(async () => {
    const share = (await rail.locator('#rail-share').boundingBox())!;
    return Math.abs(744 - 16 - (share.y + share.height));
  }).toBeLessThan(8);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1063);
  await context.close();
});
