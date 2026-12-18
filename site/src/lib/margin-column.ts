// Longread margin column (components/MarginColumn.astro): pure helpers plus the browser start function.
// The layout rules are described at the top of MarginColumn.astro.

export interface ShrinkStep {
  readonly drawing: boolean;
  readonly smallest: number;
}

// The order pictures shrink in, and how far: a drawing further in the end than a photo, whose subject must stay
// legible.
export const SHRINK_STEPS: readonly ShrinkStep[] = [
  { drawing: true, smallest: 0.6 },
  { drawing: false, smallest: 0.6 },
  { drawing: true, smallest: 0.3 },
];

export interface StackItem {
  want: number;
  low: number;
  height: number;
  top: number;
}

export interface ShrinkableItem extends StackItem {
  drawing: boolean;
  tall: number;
  rest: number;
  fit: number;
}

export interface MarginEntry extends ShrinkableItem {
  element: HTMLElement;
  picture: HTMLElement | null;
  width: number;
  guest?: boolean;
}

export interface MarginBand {
  stack: MarginEntry[];
  usual: number;
  tight: number;
  start: number;
}

/** Tops for a stack that ends by `limit`: each at its own place or below the one before, then up from the last
    as far as the limit asks. Returns how far the worst entry went above its own lowest top, and which. */
export function settleStack<T extends StackItem>(stack: T[], limit: number, between: number): { over: number; from: number } {
  let next = -Infinity;
  for (const entry of stack) {
    entry.top = Math.max(entry.want, entry.low, next);
    next = entry.top + entry.height + between;
  }
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const entry = stack[index];
    if (entry.top + entry.height > limit) entry.top = limit - entry.height;
    limit = entry.top - between;
  }
  let over = 0;
  let from = -1;
  stack.forEach((entry, index) => {
    if (entry.low - entry.top > over) [over, from] = [entry.low - entry.top, index];
  });
  return { over, from };
}

export function shrinkChain<T extends ShrinkableItem>(chain: readonly T[], need: number, steps: readonly ShrinkStep[] = SHRINK_STEPS): number {
  for (const { drawing, smallest } of steps) {
    const group = chain.filter((item) => item.drawing === drawing && item.tall > 0 && item.fit > smallest);
    const room = group.reduce((sum, item) => sum + item.tall * (item.fit - smallest), 0);
    const less = Math.min(need, room);
    if (less <= 0) continue;
    for (const item of group) {
      item.fit -= ((item.fit - smallest) * less) / room;
      item.height = item.rest + item.tall * item.fit;
    }
    need -= less;
  }
  return need;
}

export interface OverflowChoice<T> {
  action: 'next' | 'flow';
  item: T;
}

export function chooseOverflow<T extends ShrinkableItem & { guest?: boolean }>(stack: readonly T[], chain: readonly T[]): OverflowChoice<T> {
  const tallest = (items: readonly T[]) => items.reduce((most, item) => (item.height > most.height ? item : most));
  const guests = stack.filter((item) => item.guest);
  const drawings = chain.filter((item) => item.drawing);
  if (guests.length) return { action: 'next', item: guests[guests.length - 1] };
  const item = tallest(drawings.length ? drawings : chain);
  return { action: drawings.length ? 'next' : 'flow', item };
}

export function noteLineTop(lines: ArrayLike<{ top: number; height: number }>, rect: { top: number }, lineHeight: number): number {
  const last = lines[lines.length - 1] ?? rect;
  return lines.length ? last.top + last.height / 2 - lineHeight / 2 : last.top;
}

/** Places what stands in the longread's right margin from 1180px. */
export function startMarginColumn(): void {
  const body = document.querySelector<HTMLElement>('.longread-body');
  if (!body) return;
  const wide = window.matchMedia('(min-width: 1180px)');

  /** Lays the margin out once. False when it had to move a picture into the text, which changes the text's
      flow: the caller then measures again. */
  const arrange = (): boolean => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    // A picture starts a little below the top of its paragraph's first line, level with its capitals, and ends
    // as far above the paragraph's bottom edge; two in a stack and a picture and a block keep these distances.
    const inset = 0.4 * rem;
    const between = 1.65 * rem;
    const least = 1.25 * rem;
    const origin = body.getBoundingClientRect();
    const columnEdge = origin.right + parseFloat(getComputedStyle(body).marginRight) + 1;
    const placed = (element: Element) => getComputedStyle(element).position === 'absolute';
    const pictureOf = (element: Element) => element.querySelector<HTMLElement>('img, .photo-slot-frame');
    const toFlow = (element: HTMLElement) => {
      element.dataset.flow = '';
      element.style.top = '';
      const picture = pictureOf(element);
      if (picture) picture.style.width = '';
      // The text's layout changes, so every drawing moved on so far gets its own stretch back to try again.
      for (const moved of body.querySelectorAll<HTMLElement>('[data-shift], [data-aside]')) {
        moved.removeAttribute('data-shift');
        moved.removeAttribute('data-aside');
      }
      return false;
    };
    // A drawing only adds to the text, so with no room it steps aside instead of opening a gap.
    const toNext = (element: HTMLElement) => {
      element.dataset.shift = String(Number(element.dataset.shift ?? 0) + 1);
      return false;
    };
    const entry = (element: HTMLElement, want: number, low: number): MarginEntry => {
      // Measured at full size: a width this script gave the picture earlier goes first.
      const picture = pictureOf(element);
      if (picture?.style.width) picture.style.width = '';
      const height = element.getBoundingClientRect().height;
      const size = picture?.getBoundingClientRect();
      // `tall` is the picture's height at full size, `rest` what else the entry holds (a caption, a note's lines).
      return { element, picture, want, low, drawing: element.hasAttribute('data-illustration'), width: size?.width ?? 0, tall: size?.height ?? 0, rest: height - (size?.height ?? 0), fit: 1, height, top: 0 };
    };

    const bands: MarginBand[] = [];
    let stack: MarginEntry[] = [];
    let waiting: HTMLElement[] = [];
    let lefts: { element: HTMLElement; bottom: number }[] = [];
    let low = 0;
    let section = 0;
    let text: number | null = null;
    const close = (usual: number, tight: number) => {
      // `start` is where the stretch's margin begins: below the block that closed the one before.
      bands.push({ stack, usual, tight, start: low });
      [stack, lefts, section, text] = [[], [], 0, null];
    };
    for (const child of body.children as HTMLCollectionOf<HTMLElement>) {
      if (child.hasAttribute('data-aside')) continue;
      if (child.matches('.media-figure[data-layout="right"]') && placed(child)) {
        waiting.push(child);
        continue;
      }
      const rect = child.getBoundingClientRect();
      const top = rect.top - origin.top;
      const bottom = rect.bottom - origin.top;
      if (child.matches('.section-head')) section = top;
      const clear = Math.max(0, ...lefts.map((left) => left.bottom + between));
      for (const figure of waiting.splice(0)) stack.push(entry(figure, Math.max(top + inset, clear), Math.max(low, section)));
      if (getComputedStyle(child).float !== 'none') {
        lefts.push({ element: child, bottom });
      } else if (rect.right > columnEdge) {
        // A block that reaches into the margin: the stack above ends before it, and a left picture that still
        // stands here would narrow it.
        const beside = lefts.find((left) => left.bottom + least > top);
        if (beside) return toFlow(beside.element);
        close(text === null ? top - least : Math.min(text - inset, top - least), top - least);
        low = bottom + least;
      } else {
        text = bottom;
        const note = child.querySelector<HTMLElement>(':scope > .margin-note');
        if (note && placed(note)) {
          // The line the note's sentence ends on: the last line of the paragraph's words before the note.
          const words = document.createRange();
          words.setStart(child, 0);
          words.setEndBefore(note);
          const lines = words.getClientRects();
          const line = noteLineTop(lines, rect, parseFloat(getComputedStyle(child).lineHeight));
          stack.push(entry(note, line - origin.top - 0.35 * rem, Math.max(low, section)));
        }
      }
    }
    for (const figure of waiting) stack.push(entry(figure, origin.height, Math.max(low, section)));
    close(origin.height, origin.height);

    // A drawing with no room in its stretch goes to a later one (data-shift), below that one's own pictures.
    const carried: MarginEntry[][] = bands.map(() => []);
    bands.forEach((band, index) => {
      band.stack = band.stack.filter((item) => {
        const shift = Number(item.element.dataset.shift ?? 0);
        if (!shift) return true;
        if (index + shift < bands.length) carried[index + shift].push(item);
        else item.element.dataset.aside = '';
        return false;
      });
    });
    bands.forEach((band, index) => {
      for (const item of carried[index]) [item.want, item.low, item.guest] = [band.start, band.start, true];
      band.stack.push(...carried[index]);
    });

    for (const band of bands) {
      if (!band.stack.length) continue;
      let limit = band.usual;
      for (let pass = 0; ; pass += 1) {
        const { over, from } = settleStack(band.stack, limit, between);
        if (over <= 0.5) break;
        if (limit < band.tight) {
          limit = Math.min(band.tight, limit + over);
          continue;
        }
        // No room at full size: the pictures from the one that went too high to the end of the stack shrink.
        const chain = band.stack.slice(from);
        const need = shrinkChain(chain, over);
        if (need > 0.5 || pass > 8) {
          // A drawing from an earlier stretch moves on first, so it never pushes out a stretch's own drawing.
          const choice = chooseOverflow(band.stack, chain);
          return choice.action === 'next' ? toNext(choice.item.element) : toFlow(choice.item.element);
        }
      }
    }
    for (const { element, picture, top, fit, width } of bands.flatMap((band) => band.stack)) {
      const place = `${Math.round(top)}px`;
      if (element.style.top !== place) element.style.top = place;
      if (fit < 0.999 && picture) picture.style.width = `${(width * fit).toFixed(1)}px`;
    }
    return true;
  };

  const place = () => {
    if (!wide.matches) {
      // Narrower, the pictures stand in the text at the stylesheet's size.
      for (const picture of body.querySelectorAll<HTMLElement>('.media-figure[data-layout="right"] :is(img, .photo-slot-frame)')) picture.style.width = '';
      return;
    }
    for (const element of body.querySelectorAll<HTMLElement>('[data-flow]')) element.removeAttribute('data-flow');
    for (const element of body.querySelectorAll<HTMLElement>('[data-aside]')) element.removeAttribute('data-aside');
    for (const element of body.querySelectorAll<HTMLElement>('[data-shift]')) element.removeAttribute('data-shift');
    // Each round that fails moves a drawing one stretch down or a picture into the text for good, which starts
    // the drawings over; both run out, so the rounds end. The cap is only a safety net.
    for (let round = 0; round < 1000 && !arrange(); round += 1);
  };
  // The pictures show from here on, whatever happens in place() (global.css).
  const show = () => {
    try {
      place();
    } finally {
      body.dataset.placed = '';
    }
  };
  // Placing lays the text out, which is when the browser starts on the fonts it needs. `ready` waits for those,
  // and settles too when one fails to load.
  try {
    place();
  } finally {
    if (document.fonts?.status === 'loading') document.fonts.ready.then(show);
    else body.dataset.placed = '';
  }
  if (window.ResizeObserver) new ResizeObserver(place).observe(body);
  window.addEventListener('resize', place);
  document.fonts?.addEventListener('loadingdone', place);
}
