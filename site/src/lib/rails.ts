// Home keyword rails (components/keywords/Rails.astro): pure helpers plus the browser start function.
// The home script calls window.keywordRails with the shuffled list.

export type KeywordItem = Pick<Element, 'textContent'>;

export function keywordSequence(items: readonly KeywordItem[]): string {
  return items.map((item) => `${item.textContent.trim()} · `).join('');
}

/** One direction for every row. The small difference in speed keeps the rows from moving as one slab. */
export function railSpeed(row: number): number {
  return 0.26 + 0.04 * (row % 3);
}

/** More rows the narrower the screen: seven on a phone, six on one shorter than 800 px, five on a tablet or laptop,
    four from 1600 px, three from 2200 px; two on a screen too short for more. */
export function railRows(width: number, screenHeight: number, short: boolean): number {
  if (short) return 2;
  if (width < 560) return screenHeight >= 800 ? 7 : 6;
  if (width < 1600) return 5;
  return width < 2200 ? 4 : 3;
}

export function railCount(width: number, loop: number, most: number): number {
  return Math.max(1, Math.min(most, Math.floor(loop / width)));
}

export function railCopies(width: number, run: number, loop: number): number {
  return Math.ceil((width + run) / loop) + 1;
}

export function railOffset(row: number, rows: number, loop: number, scrolled: number, dragged: number, shown: number, timeline: boolean): number {
  const start = (loop * row) / rows;
  const offset = start + (timeline ? 0 : scrolled * railSpeed(row)) - dragged - shown;
  return -(((offset % loop) + loop) % loop);
}

export function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

export function demoFar(boxWidth: number): number {
  return -Math.min(96, Math.max(48, boxWidth * 0.12));
}

export function demoUnder(pointerY: number | undefined, boxTop: number, rows: number, row: number): number {
  return Math.max(1, Math.min(rows - 1, pointerY === undefined ? Math.ceil(rows / 2) : Math.round((pointerY - boxTop) / row)));
}

export function demoX(pointerX: number | undefined, boxLeft: number, boxWidth: number, hintWidth: number): number {
  return pointerX === undefined ? boxWidth * 0.62 : Math.max(boxWidth * 0.2, Math.min(boxWidth * 0.9, pointerX - boxLeft - hintWidth / 2 - 16));
}

export function demoY(rows: number, row: number, under: number, type: number, hintHeight: number): number {
  return rows > 1 ? under * row + type * 0.15 : hintHeight / 2;
}

export interface DemoFrame {
  pressing: number;
  dragging: number;
  leaving: number;
  shown: number;
  opacity: number;
  scale: number;
}

export function demoFrame(t: number, far: number): DemoFrame {
  const [press, drag, letGo] = [260, 800, 360];
  const pressing = Math.min(1, t / press);
  const dragging = ease(Math.min(1, Math.max(0, (t - press) / drag)));
  const leaving = Math.min(1, Math.max(0, (t - press - drag) / letGo));
  return {
    pressing,
    dragging,
    leaving,
    // After the handle lets go the rows run on a little, as a thrown thing does.
    shown: far * dragging + far * 0.14 * (1 - (1 - leaving) ** 3),
    opacity: pressing * (1 - leaving),
    scale: 1.15 - 0.15 * pressing,
  };
}

export function wheelDrag(deltaX: number, deltaMode: boolean): number {
  return deltaMode ? deltaX * 16 : deltaX;
}

export interface FlingStep {
  move: number;
  velocity: number;
}

export function flingStep(velocity: number, dt: number): FlingStep {
  return { move: velocity * dt, velocity: velocity * Math.exp(-dt / 325) };
}

export function throwSpeed(samples: readonly (readonly [number, number])[], timeStamp: number): number | null {
  const recent = samples.filter(([time]) => timeStamp - time <= 100);
  if (recent.length < 2) return null;
  const [[t0, x0], [t1, x1]] = [recent[0], recent[recent.length - 1]];
  const velocity = t1 > t0 ? (x1 - x0) / (t1 - t0) : 0;
  return Math.abs(velocity) > 0.1 ? Math.max(-4, Math.min(4, velocity)) : null;
}

export function startRails(): void {
  /** Called by Home.astro with the shuffled list. True when the rails took the keywords over from the list. If the
      rails fail, the stage goes and the list stays, wrapping as with reduced motion; the error still reaches the console. */
  (window as unknown as { keywordRails: (list: HTMLElement, items: Element[]) => boolean }).keywordRails = (list, items) => {
    try {
      return rails(list, items);
    } catch (error) {
      if (list.nextElementSibling?.classList.contains('kw-stage')) list.nextElementSibling.remove();
      list.classList.remove('visually-hidden');
      console.error(error);
      return false;
    }
  };

  const rails = (list: HTMLElement, items: Element[]): boolean => {
    // Reduced motion: no rails, the list simply wraps.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;

    const stage = document.createElement('div');
    stage.className = 'kw-stage kw-rails';
    stage.setAttribute('aria-hidden', 'true');
    list.after(stage);

    const element = (tag: string, className: string, text?: string) => {
      const node = document.createElement(tag);
      node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    /** Runs now, and again when the stage's width changes or a font arrives. Never for a change of height alone. */
    const onWidth = (build: (width: number) => void) => {
      let last = -1;
      const check = (force?: boolean) => {
        const width = Math.round(stage.getBoundingClientRect().width);
        if (!width || (width === last && force !== true)) return;
        last = width;
        build(width);
      };
      check();
      if (window.ResizeObserver) new ResizeObserver(() => check()).observe(stage.parentElement!);
      document.fonts?.addEventListener('loadingdone', () => check(true));
    };
    /** Runs now and once a frame while the page scrolls (only where the browser has no scroll timeline). */
    const onScroll = (update: (y: number) => void) => {
      let queued = false;
      const tick = () => {
        queued = false;
        update(window.scrollY);
      };
      window.addEventListener('scroll', () => {
        if (queued) return;
        queued = true;
        window.requestAnimationFrame(tick);
      }, { passive: true });
      tick();
    };

    const sequence = keywordSequence(items);
    // The browser moves the rows with the scroll (the scroll-driven animation above), or else the script does.
    const timeline = window.CSS?.supports?.('animation-timeline: scroll()') === true;
    if (timeline) stage.setAttribute('data-scroll-timeline', '');
    /** How far the page scrolls from top to bottom, which is the scroll timeline's length. */
    const scrollLength = () => Math.max(0, document.documentElement.scrollHeight - document.documentElement.clientHeight);
    let tracks: HTMLSpanElement[] = [];
    let dragged = 0;
    let shown = 0; // how far the demonstration has moved the rows
    let scrolled = window.scrollY;

    // One time through the words, as the rows are set now: on a hidden ruler that holds them twice, from the start of
    // the first time to the start of the second. Measured each time, so a row comes round without a jump also when the
    // font arrives after the rows were built (Safari tells nothing of that).
    const ruler = element('span', 'kw-rails-ruler');
    ruler.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;visibility:hidden';
    ruler.append(element('span', '', sequence), element('span', '', sequence));
    const loopNow = () => (ruler.lastChild as HTMLElement).getBoundingClientRect().left - (ruler.firstChild as HTMLElement).getBoundingClientRect().left;
    const place = () => {
      if (!tracks.length) return;
      const loop = loopNow();
      tracks.forEach((track, row) => {
        track.style.transform = `translate3d(${railOffset(row, tracks.length, loop, scrolled, dragged, shown, timeline)}px,0,0)`;
      });
    };

    // The demonstration: the mark comes up between two rows, drags the rows to the left, lets go and fades.
    const key = 'kw-rails-hinted';
    const hint = element('span', 'kw-rails-hint');
    hint.innerHTML = '<svg viewBox="0 0 72 12" aria-hidden="true" focusable="false"><path d="M8 1.5 2.5 6 8 10.5M2.5 6h67M64 1.5 69.5 6 64 10.5"/><circle cx="36" cy="6" r="4"/></svg>';
    // Everything that waits for the moment to play it: gone once it has played or is not needed.
    const waits = new AbortController();
    let watch: IntersectionObserver | null = null;
    let frame = 0;
    let waiting = 0;
    let settling = 0;
    let hinted = false;
    try {
      hinted = window.localStorage.getItem(key) === '1';
    } catch {
      // No storage: the demonstration plays once on every visit.
    }
    /** Shown once, or not needed: no demonstration now or on later visits, and nothing listens for one. */
    const remember = () => {
      if (hinted) return;
      hinted = true;
      window.clearTimeout(waiting);
      window.clearTimeout(settling);
      waits.abort();
      watch?.disconnect();
      try {
        window.localStorage.setItem(key, '1');
      } catch {
        // Nothing to remember it in.
      }
    };
    const stopDemo = () => {
      window.clearTimeout(waiting);
      if (!frame) return;
      window.cancelAnimationFrame(frame);
      frame = 0;
      dragged += shown;
      shown = 0;
      hint.style.opacity = '0';
    };
    /** The visitor moved the rows. */
    const moved = () => {
      stopDemo();
      remember();
    };
    let from: number | null = null;
    /** Plays beside a point on the screen (the resting pointer), or to the right of the middle of the rows. */
    const playDemo = (pointerX?: number, pointerY?: number) => {
      if (hinted || frame || !tracks.length || from !== null) return; // never under a finger that is holding the rows
      remember();
      const box = stage.getBoundingClientRect();
      const far = demoFar(box.width);
      const rows = tracks.length;
      const row = box.height / rows;
      const type = parseFloat(window.getComputedStyle(stage).fontSize) || 16;
      // Between two rows: the two nearest the pointer, or the two in the middle. The white between the letters of one
      // row and the next lies a little under the line where the rows meet. One row alone has the mark over its letters.
      const under = demoUnder(pointerY, box.top, rows, row);
      const y = demoY(rows, row, under, type, hint.offsetHeight);
      // To the left of the pointer, so the pointer does not cover it.
      const x = demoX(pointerX, box.left, box.width, hint.offsetWidth);
      hint.style.left = `${x.toFixed(0)}px`;
      hint.style.top = `${y.toFixed(1)}px`;
      const began = performance.now();
      const step = (now: number) => {
        const state = demoFrame(now - began, far);
        shown = state.shown;
        hint.style.opacity = String(state.opacity);
        hint.style.transform = `translate3d(${far * state.dragging}px,0,0) scale(${state.scale})`;
        place();
        if (state.leaving < 1) {
          frame = window.requestAnimationFrame(step);
          return;
        }
        frame = 0;
        dragged += shown;
        shown = 0;
      };
      frame = window.requestAnimationFrame(step);
    };
    const whileWaiting = { passive: true, signal: waits.signal };
    if (!hinted && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      // A mouse or a trackpad: the first time the pointer comes to rest over the rows.
      let over: [number, number] | null = null; // where the pointer is, while it is over the rows
      const rest = (event: PointerEvent) => {
        if (hinted) return;
        window.clearTimeout(waiting);
        if (event.pointerType !== 'mouse') return;
        over = [event.clientX, event.clientY];
        if (!event.buttons) waiting = window.setTimeout(() => playDemo(over?.[0], over?.[1]), 320);
      };
      stage.addEventListener('pointerenter', rest, whileWaiting);
      stage.addEventListener('pointermove', rest, whileWaiting);
      stage.addEventListener('pointerleave', () => {
        over = null;
        window.clearTimeout(waiting);
      }, whileWaiting);
      // Or the first time a scroll stops with all the rows on screen: the visitor has just seen them slide, wherever
      // the pointer is.
      window.addEventListener('scroll', () => {
        window.clearTimeout(settling);
        settling = window.setTimeout(() => {
          const box = stage.getBoundingClientRect();
          if (!hinted && box.top >= 0 && box.bottom <= window.innerHeight) playDemo(over?.[0], over?.[1]);
        }, 260);
      }, whileWaiting);
    } else if (!hinted && window.IntersectionObserver) {
      // A touch screen: once the rows have stood on screen for about two seconds with no finger on the page. A finger
      // that comes down stops the wait, and the wait starts again when the last finger lifts or a scroll goes on.
      let onScreen = false;
      let touching = false;
      const wait = () => {
        window.clearTimeout(waiting);
        if (!hinted && onScreen && !touching) waiting = window.setTimeout(() => playDemo(), 2000);
      };
      watch = new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        wait();
      }, { threshold: 0.75 });
      watch.observe(stage);
      window.addEventListener('scroll', wait, whileWaiting);
      window.addEventListener('touchstart', () => {
        touching = true;
        wait();
      }, whileWaiting);
      for (const type of ['touchend', 'touchcancel']) {
        window.addEventListener(type, (event) => {
          touching = (event as TouchEvent).touches.length > 0;
          wait();
        }, whileWaiting);
      }
    }

    // More rows the narrower the screen, since each row then holds fewer words. A screen too short for more (a phone
    // held sideways, a laptop zoomed in) keeps two, where more would push the instruction under the floating language
    // switch.
    const short = window.matchMedia('(max-height: 559px)');
    const rowsFor = (width: number) => railRows(width, window.screen.height, short.matches);
    let stageWidth = 0;
    const build = (width: number) => {
      stageWidth = width;
      const probe = element('span', 'kw-rail', sequence);
      probe.style.cssText = 'position:absolute;visibility:hidden';
      stage.append(probe);
      const loop = probe.getBoundingClientRect().width;
      probe.remove();
      if (!loop) return;
      // Never more rows than the list fills screen widths, or a row would show the same words as its neighbour.
      const most = rowsFor(width);
      const count = railCount(width, loop, most);
      // Enough copies of the words to fill the row wherever the drag and the scroll have taken it.
      const run = timeline ? railSpeed(2) * scrollLength() : 0;
      const copies = railCopies(width, run, loop);
      tracks = [];
      const rows = [];
      for (let row = 0; row < count; row += 1) {
        const line = element('div', 'kw-rail');
        // One text for all the copies: a font that arrives later then only widens or narrows the row's words, and no
        // copy starts somewhere else (which the browser counts as a layout shift).
        const track = element('span', 'kw-rail-track', sequence.repeat(copies));
        line.append(track);
        tracks.push(track);
        rows.push(line);
      }
      stage.replaceChildren(...rows, hint, ruler);
      setRuns();
      place();
    };
    /** Each row's run along the scroll timeline; more copies of the words when the page has grown past them. */
    const setRuns = () => {
      if (!timeline || !tracks.length) return;
      const length = scrollLength();
      tracks.forEach((track, row) => track.style.setProperty('--kw-run', `${(railSpeed(row) * length).toFixed(1)}px`));
      const loop = loopNow();
      const copies = railCopies(stageWidth, railSpeed(2) * length, loop);
      if (loop > 0) {
        for (const track of tracks) {
          const text = track.firstChild as Text;
          const more = copies - text.length / sequence.length;
          if (more > 0) text.appendData(sequence.repeat(more));
        }
      }
    };
    onWidth(build);
    // The page grows as the field below lays out and the images arrive, and its scroll length with it.
    if (timeline && window.ResizeObserver) new ResizeObserver(setRuns).observe(document.body);
    short.addEventListener('change', () => {
      if (!stageWidth) return;
      stopDemo();
      build(stageWidth);
    });

    if (!timeline) {
      onScroll((y) => {
        scrolled = y;
        place();
      });
    }

    // A finger that lets go of the rows while moving them throws them: they coast on at that speed and slow to a stop,
    // as a scrolled list does. A mouse moves them only while its button is down.
    let fling = 0;
    let samples: [number, number][] = []; // the finger's last positions: [time, x]
    const stopFling = () => {
      window.cancelAnimationFrame(fling);
      fling = 0;
    };
    const throwRows = (velocity: number) => {
      let last = performance.now();
      const step = (now: number) => {
        const dt = Math.min(64, now - last);
        last = now;
        const next = flingStep(velocity, dt);
        dragged += next.move;
        velocity = next.velocity;
        place();
        fling = Math.abs(velocity) > 0.02 ? window.requestAnimationFrame(step) : 0;
      };
      fling = window.requestAnimationFrame(step);
    };

    // Dragging sideways moves every row with the pointer; up and down still scrolls the page.
    let travelled = 0;
    stage.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      stopDemo();
      stopFling();
      from = event.clientX;
      travelled = 0;
      samples = [[event.timeStamp, event.clientX]];
      stage.setPointerCapture(event.pointerId);
      stage.toggleAttribute('data-dragging', true);
    });
    stage.addEventListener('pointermove', (event) => {
      if (from === null) return;
      dragged += event.clientX - from;
      travelled += Math.abs(event.clientX - from);
      from = event.clientX;
      samples.push([event.timeStamp, event.clientX]);
      if (samples.length > 6) samples.shift();
      if (travelled > 12) moved();
      place();
    });
    const release = () => {
      from = null;
      stage.toggleAttribute('data-dragging', false);
    };
    stage.addEventListener('pointerup', (event) => {
      const holding = from !== null;
      release();
      if (!holding || event.pointerType === 'mouse') return;
      // The speed over the last tenth of a second; a finger that stood still before lifting throws nothing.
      const velocity = throwSpeed(samples, event.timeStamp);
      if (velocity !== null) throwRows(velocity);
    });
    // The browser took the gesture over to scroll the page: nothing is thrown.
    stage.addEventListener('pointercancel', release);

    // A sideways swipe on a trackpad moves the rows too. A mostly vertical one is left to scroll the page.
    stage.addEventListener('wheel', (event) => {
      if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      dragged -= wheelDrag(event.deltaX, event.deltaMode !== 0);
      moved();
      place();
    }, { passive: false });

    list.classList.add('visually-hidden');
    return true;
  };
}
