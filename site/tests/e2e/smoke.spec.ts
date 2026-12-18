import { expect, test, type Page } from '@playwright/test';
import { base, expectNoHorizontalScroll, projectPaths } from './helpers.ts';

test('every page stays off search engines, in a public build too', async ({ page }) => {
  for (const path of [base, `${base}found/`, `${base}pokr-ayrum/`, `${base}en/`, `${base}hy/found/`]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute('content', 'noindex,nofollow,noarchive,noimageindex');
  }
});

test('every route renders under the base path without horizontal scroll', async ({ page }) => {
  const routes: Array<[string, string | null]> = [
    [base, 'LOST'],
    [`${base}found/`, 'FOUND'],
    [`${base}pokr-ayrum/`, 'ПОКР АЙРУМ'],
  ];
  for (const path of await projectPaths(page)) routes.push([path, 'FOUND']);
  expect(routes.length).toBeGreaterThan(3);

  for (const [path, current] of routes) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('.title-menu a')).toHaveCount(3);
    if (current) await expect(page.locator('.title-menu a[aria-current]')).toHaveText(current);
    await expectNoHorizontalScroll(page);
  }
});

test('the grain stays put when the page grows, so Chrome counts no layout shift for it', async ({ page }) => {
  // The longread runs past the screen everywhere, so the footer, which the added height would move, is off it.
  await page.goto(`${base}pokr-ayrum/`);
  const shift = await page.evaluate(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await frame();
    let total = 0;
    new PerformanceObserver((list) => { for (const entry of list.getEntries() as (PerformanceEntry & { value: number })[]) total += entry.value; }).observe({ type: 'layout-shift' });
    // Content added below the fold moves nothing on screen; an edge of the grain at a share of the page's height did.
    document.body.append(Object.assign(document.createElement('div'), { style: 'height: 3000px' }));
    await frame();
    await new Promise((resolve) => setTimeout(resolve, 100));
    return total;
  });
  expect(shift).toBe(0);
});

test('unknown routes get the 404 page', async ({ page }) => {
  const response = await page.goto(`${base}no-such-page/`);
  expect(response?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('Страница не найдена');
  await expectNoHorizontalScroll(page);
});

test('a project page’s back link names the page the visitor came from: LOST, FOUND or ПОКР АЙРУМ', async ({ page }) => {
  const back = page.locator('a.back-link');

  await page.goto(base);
  await page.locator('.object-field[data-ready="true"] a[data-testid="field-object"]').first().click();
  await expect(back).toHaveText('← Все предметы');
  await expect(back).toHaveAttribute('href', base);

  await page.goto(`${base}found/`);
  await page.locator('.catalogue a').first().click();
  await expect(back).toHaveText('← Все проекты');
  await expect(back).toHaveAttribute('href', `${base}found/`);

  // From any part of the longread, here a story's row, the link names the page, not its map.
  await page.goto(`${base}pokr-ayrum/`);
  await page.locator('.story-projects a.story-row').first().click();
  await expect(back).toHaveText('← ПОКР АЙРУМ');
  await expect(back).toHaveAttribute('href', `${base}pokr-ayrum/`);
});

test('the back link goes back in the tab’s history when the page it names is behind it', async ({ page }) => {
  await page.goto(`${base}found/`);
  await page.locator('.catalogue a').first().click();
  await expect(page.locator('.project-head h1')).toBeVisible();
  await page.locator('a.back-link').click();
  await expect(page).toHaveURL(new RegExp(`${base}found/$`));
  // Gone back, not forward to a new copy of FOUND: the project is still ahead in the history.
  expect(await page.evaluate(() => navigation.canGoForward)).toBe(true);
});

test('without the Navigation API the back link still goes back in the tab’s history', async ({ page }) => {
  // Firefox ESR and Safari before 26.2 have no window.navigation; there the link falls back on history.length.
  await page.addInitScript(() => { delete (window as { navigation?: unknown }).navigation; });
  await page.goto(`${base}found/`);
  await page.locator('.catalogue a').first().click();
  await expect(page.locator('.project-head h1')).toBeVisible();
  expect(await page.evaluate(() => 'navigation' in window)).toBe(false);
  const length = await page.evaluate(() => history.length);
  await page.locator('a.back-link').click();
  await expect(page).toHaveURL(new RegExp(`${base}found/$`));
  // Gone back: a new entry for FOUND would have made the history one longer.
  expect(await page.evaluate(() => history.length)).toBe(length);
});

test('in a tab with nothing behind it (a project opened in a new tab), the back link follows its href', async ({ context, baseURL }) => {
  const [path] = await projectPaths(await context.newPage());
  const cases: Array<[string, string, string]> = [
    [base, '← Все предметы', base],
    [`${base}found/`, '← Все проекты', `${base}found/`],
    // A filtered FOUND keeps its filter (FOUND writes the space in its address as +).
    [`${base}found/?studio=Пример студии`, '← Все проекты', `${base}found/?studio=Пример+студии`],
    [`${base}pokr-ayrum/`, '← ПОКР АЙРУМ', `${base}pokr-ayrum/`],
    [`${base}en/pokr-ayrum/`, '← POKR AYRUM', `${base}en/pokr-ayrum/`],
  ];
  for (const [from, label, target] of cases) {
    // A new tab keeps the referrer of the page it was opened from, but has no entry behind it.
    const tab = await context.newPage();
    const project = from.startsWith(`${base}en/`) ? path.replace(base, `${base}en/`) : path;
    await tab.goto(project, { referer: new URL(from, baseURL).href });
    expect(await tab.evaluate(() => navigation.canGoBack)).toBe(false);
    const back = tab.locator('a.back-link');
    await expect(back).toHaveText(label);
    await back.click();
    await expect(tab).toHaveURL(new URL(target, baseURL).href);
    await tab.close();
  }
});

test('home shows one text with its keywords and the instruction', async ({ page }) => {
  await page.goto(base);
  await expect(page.locator('.home-lead')).toHaveCount(1);
  await expect(page.locator('.home-lead')).toBeVisible();
  await expect(page.locator('.home-keywords li').first()).toBeAttached();
  await expect(page.locator('.field-instruction')).toBeVisible();
  // The instruction is the page's one instruction, set apart from the keywords by its weight.
  await expect(page.locator('.field-instruction')).toHaveCSS('font-weight', '600');
  await expect(page.locator('.field-instruction')).toHaveCSS('text-align', 'center');
  await expect(page.locator('.variant-switch')).toHaveCount(0);
});

test('home: the instruction grows with a wide screen and stays smaller than the lead', async ({ page }) => {
  await page.goto(base);
  const sizes: Record<string, { lead: number; instruction: number }> = {};
  for (const [width, height] of [[390, 664], [768, 1024], [900, 600], [1024, 768], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    const type = await page.evaluate(() => ({
      lead: parseFloat(getComputedStyle(document.querySelector('.home-lead')!).fontSize),
      instruction: parseFloat(getComputedStyle(document.querySelector('.field-instruction')!).fontSize),
    }));
    expect(type.instruction, `${width}×${height}`).toBeLessThan(type.lead);
    sizes[width] = type;
  }
  expect(sizes[1440].instruction).toBeGreaterThan(sizes[1024].instruction);
  expect(sizes[1440].instruction).toBeGreaterThanOrEqual(24);
  // Up to 1.75rem and no further.
  expect(sizes[1920].instruction).toBe(28);
});

// The keywords show as rails (components/keywords/Rails.astro): a few large rows that take the list's place on
// screen, keep the list for screen readers and stay inside the screen. They all go one way and show once per browser
// that they can be dragged.

// Two families (global.css, Base.astro): the sans names and labels, the serif sets long reading text.
const fontFiles = async (page: Page, path: string): Promise<string[]> => {
  const files: string[] = [];
  page.on('requestfinished', (request) => {
    if (request.resourceType() === 'font') files.push(new URL(request.url()).pathname.split('/').pop()!);
  });
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  page.removeAllListeners('requestfinished');
  return files;
};

test('the reading serif loads only on pages with long text', async ({ page }) => {
  for (const path of [base, `${base}found/`, `${base}hy/`]) {
    const files = await fontFiles(page, path);
    expect(files.some((file) => file.startsWith('noto-sans')), `${path}: ${files.join(' ')}`).toBe(true);
    expect(files.filter((file) => file.startsWith('noto-serif')), path).toEqual([]);
    await expect(page.locator('link[rel="preload"][as="font"]'), path).toHaveCount(1);
  }
  for (const path of [`${base}pokr-ayrum/`, (await projectPaths(page))[0]]) {
    const files = await fontFiles(page, path);
    expect(files.filter((file) => file.startsWith('noto-serif-cyrillic')), `${path}: ${files.join(' ')}`).toHaveLength(1);
    await expect(page.locator('link[rel="preload"][as="font"][href*="noto-serif-cyrillic"]'), path).toHaveCount(1);
    await expect(page.locator('link[rel="preload"][as="font"][href*="noto-serif-latin-wght"]'), path).toHaveCount(1);
  }
});

test('long text is set in the serif at one size, and what names or labels stays in the sans', async ({ page }) => {
  const type = (selector: string) => page.locator(selector).first().evaluate((node) => {
    const style = getComputedStyle(node);
    return { family: style.fontFamily.split(',')[0].replaceAll('"', ''), size: style.fontSize, style: style.fontStyle };
  });
  await page.goto(`${base}pokr-ayrum/`);
  const essay = await type('.longread-body > p');
  expect(essay.family).toBe('Site Serif');
  expect((await type('.voice blockquote')).family).toBe('Site Serif');
  for (const selector of ['.title-menu', '.longread-body .section-head', '.voice-speaker', '.story-projects', '.site-footer']) {
    expect((await type(selector)).family, selector).toBe('Site Sans');
  }
  // The column is as wide as the contents above it and the ways on below it, whichever family counts its 68ch.
  const widths = await page.evaluate(() => ['.longread-layout', '.longread-body > p', '.longread-end'].map((selector) => Math.round(document.querySelector(selector)!.getBoundingClientRect().width)));
  expect(new Set(widths).size, widths.join(' ')).toBe(1);

  // «История проекта» and «От автора» read as the essay does.
  await page.goto((await projectPaths(page))[0]);
  expect(await type('.project-text .prose')).toEqual(essay);
  expect((await type('.project-text h2')).family).toBe('Site Sans');
  expect((await type('.project-facts dd')).family).toBe('Site Sans');
});

test('YouTube loads nothing before the visitor presses play', async ({ page }) => {
  const youtubeRequests: string[] = [];
  page.on('request', (request) => {
    if (/youtube|ytimg|googlevideo/.test(new URL(request.url()).hostname)) youtubeRequests.push(request.url());
  });
  let found = false;
  for (const path of await projectPaths(page)) {
    await page.goto(path);
    if (await page.locator('a[data-youtube-id]').count()) {
      found = true;
      break;
    }
  }
  test.skip(!found, 'no YouTube media in this content');
  await page.waitForLoadState('networkidle');
  expect(youtubeRequests).toEqual([]);
  await page.route(/youtube-nocookie\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>stub</p>' }));
  await page.locator('a[data-youtube-id]').first().click();
  await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/"]')).toHaveCount(1);
});

test('English and Armenian mirror every page and the switch keeps the page', async ({ page }) => {
  const projects = await projectPaths(page);
  for (const [lang, place] of [['en', 'POKR AYRUM'], ['hy', 'ՓՈՔՐ ԱՅՐՈՒՄ']] as const) {
    for (const path of ['', 'found/', 'pokr-ayrum/', projects[0].slice(base.length)]) {
      const response = await page.goto(`${base}${lang}/${path}`);
      expect(response?.status(), `${lang}/${path}`).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('.title-place')).toHaveText(place);
      await expect(page.locator('.lang-switch a[aria-current]')).toHaveAttribute('hreflang', lang);
      await expectNoHorizontalScroll(page);
    }
  }
  await page.goto(projects[0]);
  await page.locator('.lang-switch a[hreflang="en"]').click();
  await expect(page).toHaveURL(new RegExp(`${base}en/${projects[0].slice(base.length)}$`));
  await expect(page.locator('.lang-switch a')).toHaveText(['ENG', 'RUS', 'ARM']);
});

test('a studio named on a project page links to FOUND filtered to that studio', async ({ page }) => {
  // The fixture's FOUND lists one project, so it offers no studio chips; the filter's reading of ?studio= is unit-tested.
  await page.goto(`${base}found/primer-proekta-1/`);
  const link = page.locator('.project-facts dd a', { hasText: 'Пример студии' });
  const href = new URL((await link.getAttribute('href')) ?? '', page.url());
  expect(href.pathname).toBe(`${base}found/`);
  expect(href.searchParams.get('studio')).toBe('Пример студии');
});

test('every project cover on FOUND fills its square', async ({ page }) => {
  await page.goto(`${base}found/`);
  const misfits = await page.locator('.catalogue-photo').evaluateAll((tiles) => tiles.flatMap((tile) => {
    const img = tile.querySelector('img');
    if (!img) return [];
    // The photo runs a little past the square on every side, so the square cuts off a frame at its edge.
    const a = tile.getBoundingClientRect();
    const b = img.getBoundingClientRect();
    const gap = Math.max(b.left - a.left, b.top - a.top, a.right - b.right, a.bottom - b.bottom);
    return gap > 1 || Math.abs(a.width - a.height) > 1 ? [`${img.getAttribute('src')}: ${gap}`] : [];
  }));
  expect(misfits).toEqual([]);
});

test('the full-screen photo steps through a project’s photos by button and arrow key, wrapping at the ends', async ({ page }) => {
  await page.goto(`${base}found/primer-proekta-1/`);
  const hrefs = [...new Set(await page.locator('a.zoomable').evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href)))];
  expect(hrefs.length, 'the fixture project has several photos').toBeGreaterThan(1);
  const first = page.locator('a.zoomable').first();
  await first.scrollIntoViewIfNeeded();
  await first.click();
  const dialog = page.locator('dialog.lightbox[open]');
  const image = dialog.locator('.lightbox-image');
  await expect(dialog.locator('.lightbox-count')).toHaveText(`1 / ${hrefs.length}`);
  await dialog.locator('.lightbox-next').click();
  await expect(image).toHaveAttribute('src', hrefs[1]);
  await expect(dialog, 'a step does not close the viewer').toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(image).toHaveAttribute('src', hrefs[0]);
  await page.keyboard.press('ArrowLeft');
  await expect(image).toHaveAttribute('src', hrefs[hrefs.length - 1]);
  await expect(dialog.locator('.lightbox-count')).toHaveText(`${hrefs.length} / ${hrefs.length}`);
});

test('a photo link is named by its photo’s alt text and described as opening full screen, and the viewer is named as what it is', async ({ page }) => {
  for (const path of [`${base}found/primer-proekta-1/`, `${base}pokr-ayrum/`]) {
    await page.goto(path);
    const links = page.locator('a.zoomable');
    expect(await links.count(), path).toBeGreaterThan(0);
    for (const link of await links.all()) {
      const alt = (await link.locator('img').getAttribute('alt')) ?? '';
      expect(alt, path).not.toBe('');
      await expect(link).toHaveAccessibleName(alt);
      await expect(link).toHaveAccessibleDescription('Открыть фото во весь экран');
    }
  }
  const photo = page.locator('a.zoomable').first();
  await photo.scrollIntoViewIfNeeded();
  await photo.click();
  await expect(page.locator('dialog.lightbox[open]')).toHaveAccessibleName('Фото во весь экран');
});

test('the day / night switch is a named group, and night shows the lit photo', async ({ page }) => {
  await page.goto(`${base}found/primer-proekta-3/`);
  const group = page.getByRole('radiogroup', { name: 'День и ночь' });
  await expect(group).toHaveCount(1);
  await expect(group.getByRole('radio')).toHaveCount(2);
  await expect(group.getByRole('radio', { name: 'День' })).toBeChecked();
  const day = page.locator('.daynight-frame-day');
  const night = page.locator('.daynight-frame-night');
  await expect(day).toBeVisible();
  await expect(night).toBeHidden();
  // The night photo waits for the page to load, so it does not compete with the first photos.
  await expect.poll(() => night.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  const started = await night.locator('img').evaluate((image: HTMLImageElement) => {
    const entry = performance.getEntriesByName(image.currentSrc)[0];
    const load = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).loadEventStart;
    return { request: entry?.startTime ?? -1, load };
  });
  expect(started.load).toBeGreaterThan(0);
  expect(started.request).toBeGreaterThanOrEqual(started.load);
  await expect(night).toBeHidden();
  await group.getByText('Ночь').click();
  await expect(group.getByRole('radio', { name: 'Ночь' })).toBeChecked();
  await expect(night).toBeVisible();
  await expect(day).toBeHidden();
  await expect(night).toHaveAccessibleName('Абстрактная композиция-заглушка ночью: тёмный фон и охристый круг');
});

test('night chosen before its photo arrives, even before the page’s scripts run, keeps the day photo until the night one is ready', async ({ page }) => {
  await page.goto(`${base}found/primer-proekta-3/`);
  const nightImage = page.locator('.daynight-frame-night img');
  await expect.poll(() => nightImage.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  const file = await nightImage.evaluate((image: HTMLImageElement) => image.currentSrc);
  // Again with the page's scripts and the night photo held back (routing also bypasses the cache).
  const hold = () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    return { held, release };
  };
  const scripts = hold();
  const photo = hold();
  await page.route(/\/_astro\/.*\.js$/, async (route) => { await scripts.held; await route.continue(); });
  await page.route(file, async (route) => { await photo.held; await route.continue(); });
  await page.reload({ waitUntil: 'commit' });
  const group = page.getByRole('radiogroup', { name: 'День и ночь' });
  const day = page.locator('.daynight-frame-day');
  const night = page.locator('.daynight-frame-night');
  // The tap comes before the scripts: the day photo stays.
  await group.getByText('Ночь').click();
  await expect(group.getByRole('radio', { name: 'Ночь' })).toBeChecked();
  await expect(day).toBeVisible();
  await expect(night).toBeHidden();
  // The scripts run and fetch the photo, which is still on its way: the day photo still stays.
  scripts.release();
  await expect(page.locator('.daynight')).toHaveAttribute('data-night', 'wait');
  await expect(day).toBeVisible();
  await expect(night).toBeHidden();
  photo.release();
  await expect(night).toBeVisible();
  await expect(day).toBeHidden();
  await expect.poll(() => nightImage.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
});
