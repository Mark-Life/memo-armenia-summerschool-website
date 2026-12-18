import { expect, type Page } from '@playwright/test';

export const base = '/memo-armenia-summerschool-website/';
export const longread = `${base}pokr-ayrum/`;
// The contents stand beside the text from 960px; the found objects take the margins from 1180px.
export const railed = (page: Page) => (page.viewportSize()?.width ?? 0) >= 960;

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'horizontal scroll').toBeLessThanOrEqual(0);
}

export async function projectPaths(page: Page): Promise<string[]> {
  await page.goto(`${base}found/`);
  return page.locator('.catalogue a').evaluateAll((links) => links.map((link) => new URL((link as HTMLAnchorElement).href).pathname));
}

/**
 * The fixture has five keywords and the real list over forty. This serves the home page with a list that long, so
 * that the rails reach their row cap.
 */
export const manyKeywords = [
  'ветер', 'гнездо', 'чердак', 'калитка', 'варенье', 'пасека', 'ущелье', 'родник', 'черепица', 'ключ от сарая',
  'старое фото', 'шифоньер', 'кизил', 'перепелка', 'туман над рекой', 'медная проволока', 'обои в цветочек', 'козья тропа',
  'пример', 'находка', 'память', 'деревня', 'голос', 'старая дорога', 'камень у реки', 'вода', 'ржавый гвоздь', 'сад',
  'длинная фраза из нескольких слов подряд', 'письмо', 'забор', 'пыль', 'школьный двор', 'мост', 'тень', 'яблоня',
  'пустой дом', 'эхо', 'колодец', 'соседи', 'горная тропа', 'дождь', 'окно', 'старый автобус', 'поле', 'ночь', 'песня', 'снег',
  'черепица с крыши', 'ключ от старого шкафа', 'туман над ущельем', 'красная нить', 'уроки английского', 'медная руда',
  'чай из горных трав', 'первое фортепиано', 'старые обои', 'строительная сетка', 'половинка чашки под кустом', 'облака',
];
export async function withManyKeywords(page: Page) {
  await page.route((url) => url.pathname === base, async (route) => {
    const response = await route.fetch();
    const items = manyKeywords.map((word) => `<li>${word}</li>`).join(' ');
    const html = await response.text();
    const body = html.replace(/(<ul class="home-keywords"[^>]*>)[\s\S]*?(<\/ul>)/, `$1${items}$2`);
    expect(body, 'the keyword list was replaced').not.toBe(html);
    await route.fulfill({ response, body });
  });
}

type Box = { left: number; top: number; right: number; bottom: number };
export const boxOf = (page: Page, selector: string): Promise<Box> => page.locator(selector).first().evaluate((node) => {
  const { left, top, right, bottom } = node.getBoundingClientRect();
  return { left, top, right, bottom };
});

/** Records the signal of every listener added with one, so a test can tell that such listeners are gone. */
export async function recordListenerSignals(page: Page) {
  await page.addInitScript(() => {
    const signals: AbortSignal[] = [];
    (window as unknown as { listenerSignals: AbortSignal[] }).listenerSignals = signals;
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function addEventListener(this: EventTarget, type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
      if (typeof options === 'object' && options.signal) signals.push(options.signal);
      return add.call(this, type, listener, options);
    };
  });
}
/** How many listeners added with a signal still listen, and how many there were. */
export const listening = (page: Page) => page.evaluate(() => {
  const signals = (window as unknown as { listenerSignals: AbortSignal[] }).listenerSignals;
  return { added: signals.length, left: signals.filter((signal) => !signal.aborted).length };
});

/** Each rail's sideways position, and the width after which its words repeat. */
export async function railPositions(page: Page): Promise<{ x: number[]; loop: number }> {
  return page.evaluate(() => {
    const sequence = [...document.querySelectorAll('.home-keywords li')].reduce((length, item) => length + `${item.textContent!.trim()} · `.length, 0);
    const tracks = [...document.querySelectorAll<HTMLElement>('.kw-rails .kw-rail-track')];
    return {
      // The script's transform (start, drag, throw) plus the scroll timeline's translate, where the browser has one.
      x: tracks.map((track) => {
        const style = getComputedStyle(track);
        return new DOMMatrix(style.transform).m41 + (parseFloat(style.translate) || 0);
      }),
      loop: tracks[0].getBoundingClientRect().width / (tracks[0].textContent!.length / sequence),
    };
  });
}
/** How far each rail went to the left between two readings, whatever the repeat. */
export const railShift = (before: { x: number[]; loop: number }, after: { x: number[] }) =>
  before.x.map((x, row) => (((x - after.x[row]) % before.loop) + before.loop) % before.loop);

/** The drag hint's mark, and whether this browser remembers having shown it. */
export const railsHint = (page: Page) => ({
  opacity: () => page.locator('.kw-rails-hint').evaluate((node) => Number(getComputedStyle(node).opacity)),
  remembered: () => page.evaluate(() => window.localStorage.getItem('kw-rails-hinted')),
  /**
   * Where the mark stands against the rows, in the rows' font size: its height, and how far its middle is under the
   * nearest line where two rows meet. The white between one row's letters and the next lies just under that line.
   */
  place: () => page.evaluate(() => {
    const mark = document.querySelector('.kw-rails-hint')!.getBoundingClientRect();
    const stage = document.querySelector('.kw-stage')!.getBoundingClientRect();
    const rows = document.querySelectorAll('.kw-rail').length;
    const type = parseFloat(getComputedStyle(document.querySelector('.kw-rail')!).fontSize);
    const middle = (mark.top + mark.bottom) / 2 - stage.top;
    const seam = Math.round(middle / (stage.height / rows));
    return { rows, seam, under: (middle - seam * (stage.height / rows)) / type, tall: mark.height / type, pixels: mark.height, left: mark.left, right: mark.right };
  }),
});
/** The mark hides no letter: it is slim and lies in the white between two rows. */
export async function expectMarkBetweenRows(hint: ReturnType<typeof railsHint>) {
  const mark = await hint.place();
  expect(mark.rows).toBeGreaterThan(1);
  expect(mark.seam).toBeGreaterThanOrEqual(1);
  expect(mark.seam).toBeLessThanOrEqual(mark.rows - 1);
  // No taller than the white: 0.36em, or 9px in small type, a little more while it is being pressed.
  expect(Math.min(mark.tall / 0.36, mark.pixels / 9)).toBeLessThanOrEqual(1.16);
  expect(mark.under).toBeGreaterThan(0.05);
  expect(mark.under).toBeLessThan(0.25);
  return mark;
}
