import { expect, test, type Page } from '@playwright/test';

const base = '/memo-armenia-summerschool-website/';
const many = `${base}found/primer-proekta-4/`;
const beside = `${base}found/primer-proekta-6/`;

const photosIn = (page: Page, selector: string) => page.locator(`${selector} img`).evaluateAll((images) => images.map((image) => {
  const box = image.getBoundingClientRect();
  return {
    width: box.width,
    height: box.height,
    top: Math.round(box.top),
    left: box.left,
    right: box.right,
    own: Number(image.getAttribute('width')) / Number(image.getAttribute('height')),
    sizes: (image as HTMLImageElement).sizes,
    styled: Boolean((image as HTMLElement).style.height),
  };
}));

test('a project with more than fourteen process photos gets justified rows at every width', async ({ page }) => {
  await page.goto(many);
  await expect(page.locator('.process-row')).toHaveClass(/justified/);
  for (const width of [360, 390, 768, 1024, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(async () => {
      const photos = await photosIn(page, '.process-row');
      const list = await page.locator('.process-row').evaluate((element) => {
        const box = element.getBoundingClientRect();
        return { left: box.left, right: box.right };
      });
      const rows = new Map<number, typeof photos>();
      for (const photo of photos) {
        const row = rows.get(photo.top) ?? [];
        row.push(photo);
        rows.set(photo.top, row);
      }
      const shown = `${photos.length} photos, ${rows.size} rows, tops ${[...rows.keys()].join('/')}`;
      const fine = photos.length === 17
        && rows.size > 1
        && [...rows.values()].every((row) => row.length <= 5)
        && photos.every((photo) => photo.styled
          && photo.width > 0 && photo.height > 0
          && Math.abs(photo.width / photo.height / photo.own - 1) < 0.03
          && photo.left >= list.left - 1 && photo.right <= list.right + 1
          && photo.sizes === `${Math.ceil(photo.width)}px`);
      return fine || shown;
    }, `${width}px: seventeen whole photos in justified rows of at most five, each asking for its shown width`).toBe(true);
  }
});

test('more than fourteen photos beside the texts use the same justified rows', async ({ page }) => {
  await page.goto(beside);
  await expect(page.locator('.side-photos')).toHaveClass(/justified/);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(async () => {
      const photos = await photosIn(page, '.side-photos');
      const rows = new Map<number, typeof photos>();
      for (const photo of photos) {
        const row = rows.get(photo.top) ?? [];
        row.push(photo);
        rows.set(photo.top, row);
      }
      return photos.length === 16
        && rows.size > 1
        && [...rows.values()].every((row) => row.length <= 4)
        && photos.every((photo) => photo.styled
          && photo.width > 0 && photo.height > 0
          && Math.abs(photo.width / photo.height / photo.own - 1) < 0.03
          && photo.sizes === `${Math.ceil(photo.width)}px`);
    }, `${width}px: sixteen side photos in justified rows of at most four`).toBe(true);
  }
});
