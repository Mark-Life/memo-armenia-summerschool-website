import { expect, test, type Page } from '@playwright/test';

const base = '/memo-armenia-summerschool-website/';
type Named = { tag: string; className: string; name: string; within?: string };

test.use({ channel: 'chromium', launchOptions: { ignoreDefaultArgs: ['--disable-back-forward-cache'] } });

const namedElements = () => [...document.querySelectorAll<HTMLElement>('*')]
  .filter((element) => element !== document.documentElement)
  .map((element) => ({
    tag: element.tagName,
    className: typeof element.className === 'string' ? element.className : '',
    name: getComputedStyle(element).viewTransitionName,
    within: element.closest('.project-object-link') ? 'object' : element.closest('.project-main-media') ? 'main' : undefined,
  }))
  .filter((entry) => entry.name !== 'none');

async function watchIncoming(page: Page) {
  await page.addInitScript(() => {
    addEventListener('pageshow', (event) => {
      if (event.persisted) (window as Window & { __bfcache?: boolean }).__bfcache = true;
    });
    addEventListener('pagereveal', (event) => {
      if (!event.viewTransition) return;
      event.viewTransition.ready.then(() => {
        const names = [...document.querySelectorAll<HTMLElement>('*')]
          .filter((element) => element !== document.documentElement)
          .map((element) => ({
            tag: element.tagName,
            className: typeof element.className === 'string' ? element.className : '',
            name: getComputedStyle(element).viewTransitionName,
            within: element.closest('.project-object-link') ? 'object' : element.closest('.project-main-media') ? 'main' : undefined,
          }))
          .filter((entry) => entry.name !== 'none');
        sessionStorage.setItem('__vt-reveal', JSON.stringify(names));
      }, () => {});
    });
  });
}

async function watchOutgoing(page: Page) {
  await page.evaluate(() => {
    addEventListener('pageswap', (event) => {
      const names = [...document.querySelectorAll<HTMLElement>('*')]
        .filter((element) => element !== document.documentElement)
        .map((element) => ({
          tag: element.tagName,
          className: typeof element.className === 'string' ? element.className : '',
          name: getComputedStyle(element).viewTransitionName,
        }))
        .filter((entry) => entry.name !== 'none');
      sessionStorage.setItem('__vt-swap', JSON.stringify({ active: Boolean(event.viewTransition), names }));
    });
  });
}

async function morphOf(page: Page, selector: string, outgoing: Named[], incoming: Named[]) {
  await watchOutgoing(page);
  await page.evaluate(() => {
    sessionStorage.removeItem('__vt-swap');
    sessionStorage.removeItem('__vt-reveal');
  });
  await Promise.all([
    page.waitForURL(/\/found\/[^/]+\/$/),
    page.locator(selector).click(),
  ]);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('__vt-reveal')), { timeout: 10_000 }).not.toBeNull();
  const swap = await page.evaluate(() => JSON.parse(sessionStorage.getItem('__vt-swap') ?? 'null') as { active: boolean; names: Named[] });
  const reveal = await page.evaluate(() => JSON.parse(sessionStorage.getItem('__vt-reveal') ?? 'null') as Named[]);
  expect(swap.active, 'view transition on the old page').toBe(true);
  expect(swap.names, 'named element on the old page').toEqual(outgoing);
  expect(reveal, 'named element on the new page').toEqual(incoming);
}

test('a clicked object or tile morphs into its project page and Back still restores from page cache', async ({ page }) => {
  await watchIncoming(page);
  await page.goto(base);
  await expect(page.locator('.object-field[data-ready="true"]')).toBeVisible();
  await page.evaluate(() => {
    (window as Window & { __bfcacheMarker?: string }).__bfcacheMarker = 'lost';
  });

  await morphOf(
    page,
    '.object-card[data-object="o9007"]',
    [{ tag: 'SPAN', className: 'object-figure', name: 'object-morph' }],
    [{ tag: 'IMG', className: '', name: 'object-morph', within: 'object' }],
  );
  await expect(page).toHaveURL(`${base}found/primer-proekta-5/`);

  await page.goBack({ waitUntil: 'commit' });
  await expect.poll(() => page.evaluate(() => ({
    marker: (window as Window & { __bfcacheMarker?: string }).__bfcacheMarker,
    restored: (window as Window & { __bfcache?: boolean }).__bfcache,
  }))).toEqual({ marker: 'lost', restored: true });
  await expect.poll(() => page.evaluate(namedElements)).toEqual([]);

  await page.goto(`${base}found/`);
  await expect(page.locator('.catalogue-tile').first()).toBeVisible();
  await morphOf(
    page,
    'a.catalogue-tile[href*="primer-proekta-4"]',
    [{ tag: 'IMG', className: '', name: 'photo-morph' }],
    [{ tag: 'IMG', className: '', name: 'photo-morph', within: 'main' }],
  );
  await expect(page).toHaveURL(`${base}found/primer-proekta-4/`);
});
