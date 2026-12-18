// Justified photo rows (JustifiedRows.astro): pure solver plus its browser start function.

export interface JustifiedInput {
  ratios: readonly number[];
  beside: boolean;
  width: number;
  gap: number;
  target: number;
  screen: number;
  column: number;
}

export interface JustifiedPlacement {
  index: number;
  marginRight: string;
  width: string;
  imageHeight: string;
  sizes: string;
}

interface Photo {
  index: number;
  ratio: number;
}

interface Candidate {
  cost: number;
  rows: Photo[][];
  heights: number[];
}

/** Every way to cut the photos, in their order, into rows: 2^(n-1) cuts, few for a page. */
export function solveJustifiedLayout({ ratios, beside, width, gap, target, screen, column }: JustifiedInput): JustifiedPlacement[] {
  const items = ratios.map((ratio, index) => ({ index, ratio }));
  const n = items.length;
  if (n === 0 || n > 14) return [];
  const most = beside ? 4 : 5;
  // Narrow, or under the texts: rows near a comfortable height. A row across a wide page is lower for its width.
  const ideal = beside || width < 700 ? Math.min(300, Math.max(150, width * 0.42)) : Math.min(360, Math.max(220, width * 0.22));
  const narrowest = width < 700 ? width * 0.3 : 160;
  const tallest = beside ? Infinity : width < 700 ? screen : ideal * 1.6;
  const cap = (row: readonly Photo[]) => (!beside && n === 1 ? Math.min(column / row[0].ratio, screen) : tallest);
  let best: Candidate | null = null;
  for (let mask = 0; mask < 1 << (n - 1); mask += 1) {
    const rows: Photo[][] = [];
    let start = 0;
    for (let index = 1; index <= n; index += 1) {
      if (index === n || mask & (1 << (index - 1))) {
        rows.push(items.slice(start, index));
        start = index;
      }
    }
    if (rows.some((row) => row.length > most)) continue;
    const filled = rows.map((row) => (width - gap * (row.length - 1)) / row.reduce((sum, { ratio }) => sum + ratio, 0));
    const heights = filled.map((height, index) => Math.min(height, cap(rows[index])));
    const total = heights.reduce((sum, height) => sum + height, 0) + gap * (rows.length - 1);
    // Too low or too narrow to see, or one photo taller than the column is wide: allowed, but last resorts. So is a
    // row that stops short of the edge above another row.
    const odd = heights.reduce((sum, height, index) => sum
      + Math.max(0, 110 - height) * 20
      + rows[index].reduce((narrow, { ratio }) => narrow + Math.max(0, narrowest - height * ratio), 0) * 20
      + Math.max(0, height - width * 1.05) * 2
      + (index < rows.length - 1 ? (filled[index] - height) * 4 : 0), 0);
    const near = heights.reduce((sum, height) => sum + Math.abs(height - ideal), 0);
    const cost = (target ? Math.abs(total - target) + near * 0.3 : near) + odd;
    if (!best || cost < best.cost) best = { cost, rows, heights };
  }
  const chosen = best!;
  const placements: JustifiedPlacement[] = [];
  chosen.rows.forEach((row, index) => {
    const height = chosen.heights[index];
    // A row that stops short of the edge keeps the next row's photos from moving up into its room.
    const rest = width - gap * (row.length - 1) - row.reduce((sum, { ratio }) => sum + Math.floor(height * ratio * 100) / 100, 0);
    row.forEach(({ index: itemIndex, ratio }, at) => {
      // Rounded down, so a row never overflows the column and wraps early.
      const shown = Math.floor(height * ratio * 100) / 100;
      placements.push({
        index: itemIndex,
        marginRight: at === row.length - 1 && index < chosen.rows.length - 1 && rest > 1 ? `${Math.floor(rest)}px` : '',
        width: `${shown}px`,
        imageHeight: `${Math.floor(height * 100) / 100}px`,
        sizes: `${Math.ceil(shown)}px`,
      });
    });
  });
  return placements;
}

/** Sets the list of photos right before the script in justified rows (see JustifiedRows.astro). */
export function startJustifiedRows(): void {
  const list = document.currentScript?.previousElementSibling as HTMLElement | null;
  if (!list) return;
  const beside = list.dataset.justify === 'beside';
  const texts = beside ? list.closest('.project-story')?.querySelector<HTMLElement>('.project-texts') : null;
  const wide = window.matchMedia('(min-width: 900px)');
  const items = [...list.children].map((item) => {
    const img = item.querySelector('img') as HTMLImageElement;
    return { item: item as HTMLElement, img, source: item.querySelector('source'), ratio: Number(img.getAttribute('width')) / Number(img.getAttribute('height')) || 1.5 };
  });
  if (items.length === 0 || items.length > 14) return;
  const ratios = items.map(({ ratio }) => ratio);
  let last = '';
  let screenWidth = 0;
  let screen = 0;
  const lay = () => {
    list.classList.add('justified');
    // The exact width, less half a pixel: clientWidth rounds, and a row a hair too wide would wrap.
    const width = list.getBoundingClientRect().width - 0.5;
    const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
    const target = beside && wide.matches && texts ? texts.getBoundingClientRect().height : 0;
    if (window.innerWidth !== screenWidth) {
      screenWidth = window.innerWidth;
      screen = window.innerHeight * 0.75;
    }
    const column = beside ? width : Math.min(width, document.querySelector('.project-texts')?.getBoundingClientRect().width || width);
    const key = `${width}|${Math.round(target)}|${gap}|${Math.round(column)}|${Math.round(screen)}`;
    if (key === last) return;
    last = key;
    for (const placement of solveJustifiedLayout({ ratios, beside, width, gap, target, screen, column })) {
      const { item, img, source } = items[placement.index];
      item.style.marginRight = placement.marginRight;
      item.style.width = placement.width;
      img.style.height = placement.imageHeight;
      // The file for the width it is shown at; the AVIF <source> picks the file when the browser can show it.
      img.sizes = placement.sizes;
      if (source) source.sizes = placement.sizes;
    }
  };
  lay();
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(lay);
    observer.observe(list);
    if (texts) observer.observe(texts);
  }
  window.addEventListener('resize', lay);
  document.fonts?.addEventListener('loadingdone', lay);
}
