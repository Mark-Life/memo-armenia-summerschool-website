import { expect, test, type Page } from '@playwright/test';
import { longread } from './helpers.ts';

test('a quotation is a voice: a sheet of its own with the speaker’s name, apart from the essay text', async ({ page }) => {
  await page.goto(longread);
  const body = page.locator('.longread-body');
  const voices = body.locator('figure.voice');
  await expect(voices).toHaveCount(2);

  // The speaker line above the first quotation is its caption now, without the colon, and no longer a paragraph.
  const named = voices.first();
  await expect(named.locator('figcaption')).toHaveText('Пример рассказчицы, вымышленная жительница');
  await expect(body.locator(':scope > p', { hasText: 'Пример рассказчицы' })).toHaveCount(0);
  // The marks around the whole quotation go (the sheet draws one of its own); the quotation inside keeps its marks.
  await expect(named.locator('blockquote p')).toHaveText(/^Вымышленная цитата.*«Имя стоит над словами».*рисует сам\.$/);
  // A quotation the author's paragraph introduces has no caption.
  await expect(voices.nth(1).locator('figcaption')).toHaveCount(0);
  await expect(voices.nth(1).locator('blockquote')).toHaveText('Вымышленная цитата без строки с именем');

  const look = await named.evaluate((voice) => {
    const quote = getComputedStyle(voice.querySelector('blockquote')!);
    const essay = getComputedStyle(voice.parentElement!.querySelector(':scope > p')!);
    return {
      sheet: getComputedStyle(voice).backgroundColor,
      paper: getComputedStyle(document.body).backgroundColor,
      mark: getComputedStyle(voice, '::before').content,
      quoteSize: parseFloat(quote.fontSize),
      essaySize: parseFloat(essay.fontSize),
      style: quote.fontStyle,
    };
  });
  expect(look.sheet).not.toBe(look.paper);
  expect(look.mark).toBe('"«"');
  expect(look.quoteSize / look.essaySize).toBeCloseTo(1.15, 2);
  expect(look.style).toBe('normal');

  // On a phone the sheet runs from edge to edge of the screen; wider, it keeps the text column's two edges, and from
  // 1180px it reaches into the right margin as far as a wide photo does.
  const width = page.viewportSize()!.width;
  const sheet = (await named.boundingBox())!;
  // The text column is a paragraph's width: from 1180px the body's own box takes in the right margin too.
  const column = (await body.locator(':scope > p').first().boundingBox())!;
  if (width < 560) {
    expect(sheet.x).toBeCloseTo(0, 0);
    expect(sheet.width).toBeCloseTo(width, 0);
    // Its words keep the essay's left edge.
    expect((await named.locator('blockquote').boundingBox())!.x).toBeCloseTo(column.x, 0);
  } else if (width < 1180) {
    expect(sheet.x).toBeCloseTo(column.x, 0);
    expect(sheet.width).toBeCloseTo(column.width, 0);
  } else {
    expect(sheet.x).toBeCloseTo(column.x, 0);
    const wide = body.locator('.media-figure[data-layout="wide"]').first();
    if (await wide.count()) {
      const photo = (await wide.boundingBox())!;
      expect(sheet.x + sheet.width).toBeCloseTo(photo.x + photo.width, 0);
    }
    expect(sheet.x + sheet.width).toBeGreaterThan(column.x + column.width + 100);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});

// The fixture has no side picture, so its photo is copied in before a block: on a side, at a given proportion, with
// no caption. A copy changes no size the page's script watches, so it is told to lay the margin out again.
type Copy = { before: string; side: 'left' | 'right'; ratio: string; drawing?: boolean };
const withPictures = (page: Page, copies: Copy[]) => page.evaluate(async (copies) => {
  const body = document.querySelector('.longread-body')!;
  const photo = body.querySelector('.media-figure')!;
  for (const { before, side, ratio, drawing } of copies) {
    const copy = photo.cloneNode(true) as HTMLElement;
    copy.dataset.layout = side;
    if (drawing) copy.dataset.illustration = '';
    copy.dataset.test = '';
    copy.querySelector('figcaption')?.remove();
    copy.querySelector('img')!.style.aspectRatio = ratio;
    [...body.children].find((child) => child.textContent!.trim().startsWith(before))!.before(copy);
  }
  await document.fonts.ready;
  window.dispatchEvent(new Event('resize'));
  const box = (element: Element) => {
    const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
    return { left, right, top, bottom, width, height };
  };
  type Box = ReturnType<typeof box>;
  const hit = (a: Box, b: Box) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const pictures = [...body.querySelectorAll('[data-test]')];
  const beside = (element: Element) => getComputedStyle(element).float !== 'none' || getComputedStyle(element).position === 'absolute';
  const flow = [...body.children].filter((child) => !beside(child));
  return {
    pictures: pictures.map((picture) => ({ ...box(picture), beside: beside(picture), shown: getComputedStyle(picture).display !== 'none', next: box(picture.nextElementSibling!).top })),
    column: box(body.querySelector(':scope > p')!),
    sheets: [...body.querySelectorAll(':scope > .voice')].map(box),
    // A gap: more space between two blocks of the column than the larger of their margins.
    gaps: flow.slice(1).flatMap((block, index) => {
      const space = box(block).top - box(flow[index]).bottom;
      const margins = Math.max(parseFloat(getComputedStyle(flow[index]).marginBottom), parseFloat(getComputedStyle(block).marginTop), 0);
      return space > margins + 1 ? [`${Math.round(space)}px above «${block.textContent!.trim().slice(0, 30)}»`] : [];
    }),
    // What a picture lies over: another picture, a sheet, a story block, a wide photo, the margin note.
    covered: pictures.flatMap((picture) => [...body.querySelectorAll(':scope > .voice, :scope > .story-projects, :scope > .media-figure, .margin-note')]
      .filter((other) => other !== picture && hit(box(other), box(picture))).map((other) => other.className)),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}, copies);

test('on a tablet a side picture stands between the paragraphs: a photo spans the column, a drawing is small in its middle', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a tablet width');
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto(longread);
  const { pictures, column, sheets, gaps, covered, overflow } = await withPictures(page, [
    { before: 'Вымышленный абзац истории', side: 'right', ratio: '3 / 2' },
    { before: 'Ещё один вымышленный абзац, который', side: 'left', ratio: '3 / 2' },
  ]);
  for (const picture of pictures) {
    expect(picture.beside).toBe(false);
    expect(picture.left).toBeCloseTo(column.left, 0);
    expect(picture.width).toBeCloseTo(column.width, 0);
    expect(picture.next).toBeGreaterThan(picture.bottom);
  }
  for (const sheet of sheets) expect(sheet.width).toBeCloseTo(column.width, 0);
  expect(gaps).toEqual([]);
  expect(covered).toEqual([]);
  expect(overflow).toBeLessThanOrEqual(0);

  const drawing = await page.locator('.longread-body [data-test]').first().evaluate((picture) => {
    (picture as HTMLElement).dataset.illustration = '';
    const { left, right, width } = picture.getBoundingClientRect();
    return { middle: (left + right) / 2, width };
  });
  expect(drawing.width).toBe(300);
  expect(drawing.middle).toBeCloseTo((column.left + column.right) / 2, 0);
});

test('from 1180px margin pictures move up to end above the next sheet, which stays whole, and leave no gap', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the margin shows from 1180px');
  for (const { width, ratio, shrinks } of [{ width: 1440, ratio: '3 / 1', shrinks: false }, { width: 1440, ratio: '2 / 1', shrinks: true }, { width: 1200, ratio: '3 / 2', shrinks: false }]) {
    const at = `${width}px, ${ratio}`;
    await page.setViewportSize({ width, height: 900 });
    await page.goto(longread);
    // The section on the team ends the text: a sheet after it gives its pictures something to end above.
    await page.evaluate(() => document.querySelector('.longread-body')!.append(document.querySelector('.longread-body > .voice')!.cloneNode(true)));
    const { pictures: [first, last], column, sheets, gaps, covered, overflow } = await withPictures(page, [
      { before: 'Вымышленный абзац о том, как студия', side: 'right', ratio },
      { before: 'Последний вымышленный абзац', side: 'right', ratio },
    ]);
    expect(first.beside && last.beside, at).toBe(true);
    expect(first.left, at).toBeCloseTo(column.right + 40, 0);
    // Stacked in the text's order, the last one higher than its paragraph and clear of the sheet.
    expect(last.top, at).toBeGreaterThan(first.bottom + 20);
    expect(last.top, at).toBeLessThan(last.next);
    expect(sheets.at(-1)!.top - last.bottom, at).toBeGreaterThanOrEqual(19);
    const pictureWidths = await page.locator('.longread-body [data-test] img').evaluateAll((images) => images.map((image) => image.getBoundingClientRect().width));
    for (const shown of pictureWidths) {
      if (shrinks) expect(shown, at).toBeLessThan(first.width - 1);
      else expect(shown, at).toBeCloseTo(first.width, 0);
      expect(shown, at).toBeGreaterThanOrEqual(first.width * 0.6 - 1);
    }
    for (const sheet of sheets) expect(sheet.width, at).toBeCloseTo(sheets[0].width, 0);
    expect(sheets[0].width, at).toBeGreaterThan(column.width + 100);
    expect(gaps, at).toEqual([]);
    expect(covered, at).toEqual([]);
    expect(overflow, at).toBeLessThanOrEqual(0);
  }
});

test('from 1180px a side picture with no room beside its text stands between the paragraphs', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the margin shows from 1180px');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(longread);
  // Each is far taller than the one line of text between its heading and the sheet.
  const { pictures, column, sheets, gaps, covered } = await withPictures(page, [
    { before: 'Вымышленный абзац истории', side: 'right', ratio: '3 / 5' },
    { before: 'Ещё один вымышленный абзац, который', side: 'left', ratio: '3 / 5' },
  ]);
  for (const picture of pictures) {
    expect(picture.beside).toBe(false);
    expect(picture.left).toBeCloseTo(column.left, 0);
    expect(picture.width).toBeCloseTo(column.width, 0);
  }
  expect(sheets[0].width).toBeCloseTo(sheets[1].width, 0);
  expect(gaps).toEqual([]);
  expect(covered).toEqual([]);
});

test('from 1180px a drawing with no room beside its text moves down the margin rather than open a gap in it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the margin shows from 1180px');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(longread);
  // Far taller than the one line of text between its heading and the sheet, as is the photo after it.
  const { pictures, column, sheets, gaps, covered } = await withPictures(page, [
    { before: 'Вымышленный абзац истории', side: 'right', ratio: '3 / 5', drawing: true },
    { before: 'Ещё один вымышленный абзац, который', side: 'right', ratio: '3 / 5' },
  ]);
  const [drawing, photo] = pictures;
  expect(drawing.shown).toBe(true);
  expect(drawing.beside).toBe(true);
  expect(drawing.left).toBeGreaterThan(column.right);
  // Past the sheet that ends its own passage, and in the next stretch with room: beside the second story's
  // text, which the photo, standing between the paragraphs, makes tall enough.
  expect(drawing.top).toBeGreaterThan(sheets[0].bottom);
  expect(drawing.bottom).toBeLessThan(sheets[1].top);
  expect(photo.shown).toBe(true);
  expect(photo.beside).toBe(false);
  expect(gaps).toEqual([]);
  expect(covered).toEqual([]);

  // Narrower the drawing stands between the paragraphs, small, where it is written.
  await page.setViewportSize({ width: 900, height: 900 });
  await expect(page.locator('.longread-body [data-test][data-illustration]')).toBeVisible();
});

test('from 1180px the margin waits for the fonts, and their arrival moves neither it nor the text column', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the margin shows from 1180px');
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const arrive of [true, false]) {
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/*.woff2', async (route) => {
      await held;
      await (arrive ? route.continue() : route.abort());
    });
    await page.goto(longread, { waitUntil: 'commit' });
    const note = page.locator('.longread-body .margin-note').first();
    const column = page.locator('.longread-body > p').first();
    await note.waitFor({ state: 'attached' });
    await expect(column).toBeVisible();
    await expect(note).toBeHidden();
    const { x, width } = (await column.boundingBox())!;
    release();
    // Shown once the fonts are in, and also when they fail.
    await expect(note).toBeVisible();
    const settled = (await column.boundingBox())!;
    expect([settled.x, settled.width]).toEqual([x, width]);
    await page.unroute('**/*.woff2');
  }
});

test('a margin note follows its paragraph, and from 1180px stands in the right margin without a gap in the text', async ({ page, isMobile }) => {
  for (const width of isMobile ? [360] : [900, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(longread);
    const found = await page.evaluate(async () => {
      const body = document.querySelector('.longread-body')!;
      const note = body.querySelector<HTMLElement>(':scope > p > .margin-note')!;
      const paragraph = note.parentElement!;
      // A wide photo right after the paragraph reaches into the margin, so the note has to end above it.
      const photo = body.querySelector('.media-figure[data-layout="wide"]')!.cloneNode(true) as HTMLElement;
      paragraph.after(photo);
      await document.fonts.ready;
      // Between two wide photos one short paragraph has no room for the note beside it; with more text above, it has.
      window.dispatchEvent(new Event('resize'));
      const cramped = getComputedStyle(note).position;
      for (let count = 0; count < 3; count += 1) paragraph.before(body.querySelector(':scope > p')!.cloneNode(true));
      window.dispatchEvent(new Event('resize'));
      const words = document.createRange();
      words.setStart(paragraph, 0);
      words.setEndBefore(note);
      const [text, noted, block, wide] = [words, note, paragraph, photo].map((part) => part.getBoundingClientRect());
      return {
        role: note.getAttribute('role'),
        cramped,
        position: getComputedStyle(note).position,
        text: { right: text.right, bottom: text.bottom },
        note: { left: noted.left, top: noted.top, bottom: noted.bottom },
        paragraph: { right: block.right, bottom: block.bottom },
        photo: { top: wide.top, right: wide.right },
        photoMargin: parseFloat(getComputedStyle(photo).marginTop),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(found.role).toBe('note');
    expect(found.overflow, `${width}px`).toBeLessThanOrEqual(0);
    if (width < 1180) {
      // In the text: the paragraph's last lines, under its words.
      expect(found.position, `${width}px`).toBe('static');
      expect(found.note.top, `${width}px`).toBeGreaterThanOrEqual(found.text.bottom);
      expect(found.note.bottom, `${width}px`).toBeLessThanOrEqual(found.paragraph.bottom + 1);
    } else {
      // In the margin: right of the text column, higher than its line so that it ends above the photo.
      expect(found.cramped).toBe('static');
      expect(found.position).toBe('absolute');
      expect(found.note.left).toBeGreaterThan(found.paragraph.right + 30);
      expect(found.note.top).toBeLessThan(found.text.bottom);
      expect(found.photo.top - found.note.bottom).toBeGreaterThanOrEqual(19);
      expect(found.paragraph.bottom - found.text.bottom).toBeLessThan(8);
      // The photo starts right below the paragraph and reaches into the margin, under the note.
      expect(found.photo.top - found.paragraph.bottom).toBeLessThanOrEqual(found.photoMargin + 1);
      expect(found.photo.right).toBeGreaterThan(found.note.left + 100);
    }
  }
});

test('on a 1280px laptop a voice reaches into the right margin, short of the page edge', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a laptop width');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(longread);
  const column = (await page.locator('.longread-body > p').first().boundingBox())!;
  const sheet = (await page.locator('.longread-body figure.voice').first().boundingBox())!;
  expect(sheet.x).toBeCloseTo(column.x, 0);
  expect(sheet.x + sheet.width).toBeGreaterThan(column.x + column.width + 100);
  expect(sheet.x + sheet.width).toBeLessThan(1280 - 16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
});

test('on a wide screen a voice’s words fill its sheet to the right padding', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a desktop width');
  for (const width of [1280, 1512, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(longread);
    const sheet = (await page.locator('.longread-body figure.voice').first().boundingBox())!;
    const quote = (await page.locator('.longread-body figure.voice blockquote').first().boundingBox())!;
    expect(sheet.x + sheet.width - (quote.x + quote.width)).toBeCloseTo(40, 0);
  }
});

test('at the end of the text the share links in the margin dissolve and the contents ride down into their room', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the margin column shows from 960px');
  await page.goto(longread);
  const share = page.locator('.longread-rail .share-row');
  await expect(share).toBeVisible();
  const at = async (fromTop: number) => {
    await page.evaluate((y) => {
      const layout = document.querySelector('.longread-layout')!;
      window.scrollTo(0, layout.getBoundingClientRect().bottom + window.scrollY - y);
    }, fromTop);
    // The script follows the scroll on the next frame.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    return page.evaluate(() => {
      const links = [...document.querySelectorAll('.longread-rail .toc-list a')];
      const rail = document.querySelector('.longread-rail')!.getBoundingClientRect();
      return { first: links[0].getBoundingClientRect().top, last: links.at(-1)!.getBoundingClientRect().bottom, railBottom: rail.bottom };
    });
  };
  // The end of the text stands in the middle of the screen: the column has run out, the share links dissolve,
  // and the list holds its place at the top.
  const middle = await at(page.viewportSize()!.height / 2);
  await expect(share).toBeHidden();
  expect(middle.first).toBeGreaterThanOrEqual(0);
  expect(middle.first).toBeLessThan(60);
  // Further on, the list rests on the column's end, where the share links ended.
  const high = await at(150);
  expect(high.last).toBeLessThanOrEqual(high.railBottom + 1);
  expect(high.last).toBeGreaterThan(high.railBottom - 40);
  // Back up, the share links come back.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(share).toBeVisible();
});

test('a longread photo opens full screen on click and closes on another', async ({ page }) => {
  await page.goto(longread);
  const link = page.locator('.longread-body .media-figure a.zoomable').first();
  await link.scrollIntoViewIfNeeded();
  const href = await link.getAttribute('href');
  expect(href, 'a large copy').toMatch(/\.webp$/);
  await link.click();
  const dialog = page.locator('dialog.lightbox[open]');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.lightbox-image')).toHaveAttribute('src', new RegExp(`${href!.replace(/[.]/g, '\\.')}$`));
  expect(await dialog.locator('.lightbox-image').getAttribute('alt')).toBeTruthy();
  await dialog.click();
  await expect(page.locator('dialog.lightbox[open]')).toHaveCount(0);
});

test('the projects a story names all show, none folded away', async ({ page }) => {
  await page.goto(longread);
  const blocks = page.locator('.story-projects');
  expect(await blocks.count()).toBeGreaterThan(0);
  await expect(page.locator('.story-projects details')).toHaveCount(0);
  for (const row of await page.locator('.story-projects .story-row').all()) {
    await row.scrollIntoViewIfNeeded();
    await expect(row).toBeVisible();
  }
});
