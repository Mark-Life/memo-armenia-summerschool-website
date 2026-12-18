import { expect, test } from '@playwright/test';

const base = '/memo-armenia-summerschool-website/';

test('links prefetch before the click: on hover or focus with a mouse, on load on a touch screen', async ({ page }, info) => {
  if (info.project.use.hasTouch) {
    await page.goto(base);
    await page.waitForSelector('.object-field[data-ready="true"]');
    await expect(page.locator('link[rel="prefetch"]').first()).toHaveAttribute('href', /\/found\//, { timeout: 5000 });
  } else {
    await page.goto(`${base}found/`);
    await expect(page.locator('link[rel="prefetch"]')).toHaveCount(0);
    const tiles = page.locator('.catalogue a');
    await tiles.first().hover();
    const hovered = await tiles.first().getAttribute('href');
    await expect(page.locator('link[rel="prefetch"]')).toHaveAttribute('href', new RegExp(`${hovered}$`), { timeout: 3000 });
    await tiles.nth(1).focus();
    const focused = await tiles.nth(1).getAttribute('href');
    await expect(page.locator(`link[rel="prefetch"][href$="${focused}"]`)).toHaveCount(1, { timeout: 3000 });
  }
});
