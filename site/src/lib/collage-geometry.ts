// Geometry, seeded randomness and layout metrics of the LOST object field.
export type VisibleBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Serializable object descriptor, built at build time for the field. */
export type FieldObject = {
  id: string;
  /** Base-aware project URL. */
  href: string;
  /** The object's one text: part of the link's accessible name, and the card shown on hover and focus with a fine
      pointer. */
  label: string;
  /** Team preview, a placeholder only: what its circle means, shown in the card in place of the label. */
  note?: string;
  projectTitle: string;
  alt: string;
  /** Optimized web image: WebP src and srcset, the same widths as AVIF in avifSrcset. Absent for a placeholder. */
  image?: { src: string; srcset: string; avifSrcset: string; width: number; height: number };
  /** Team preview: a circle instead of an object whose project is uncertain (grey) or has none yet (red). */
  placeholder?: 'uncertain' | 'unknown';
  /** Pixel size of the original cut-out. */
  intrinsicSize: { width: number; height: number };
  /** Normalized bounding box of the visible (non-transparent) pixels. */
  visibleAlphaBounds: VisibleBounds;
  visualWeight?: number;
  /** A hand correction of the size the rules give the object (1 = none). */
  scale?: number;
};

/** What the solver and the browser need to lay the field out; the rest of an object is already in the markup. */
export type FieldGeometry = Pick<FieldObject, 'id' | 'visualWeight' | 'scale' | 'intrinsicSize' | 'visibleAlphaBounds'>;
export type CollageItem = FieldGeometry;

export type CollagePlacement = {
  id: string;
  /** The protected link rectangle. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Size of the visible cut-out before rotation. It is centred on the link rectangle. */
  artWidth: number;
  artHeight: number;
  rotation: number;
  layer: number;
};

export type CollageLayout = {
  canvasHeight: number;
  densityColumns: number;
  placements: CollagePlacement[];
};

export const MIN_TARGET = 48;

export const clamp = (minimum: number, value: number, maximum: number) => Math.min(maximum, Math.max(minimum, value));

function hashKey(state: number, key: string) {
  let hash = state;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash;
}

export function randomUnit(seed: number, key: string) {
  return finishUnit(hashKey((2166136261 ^ seed) >>> 0, key));
}

/** randomUnit(seed, `${prefix}${index}`), hashing the prefix once for the solver's many candidates. */
export function seededSequence(seed: number, prefix: string) {
  const state = hashKey((2166136261 ^ seed) >>> 0, prefix);
  return (index: number) => finishUnit(hashKey(state, String(index)));
}

function finishUnit(state: number) {
  let hash = state;
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 2246822507);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 3266489909);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 4294967296;
}

export type Rect = { x: number; y: number; width: number; height: number };

function horizontalOverlap(left: { x: number; width: number }, right: { x: number; width: number }, gap: number) {
  return left.x < right.x + right.width + gap && left.x + left.width + gap > right.x;
}

function protectedOverlap(candidate: Rect, placement: Rect, gap: number) {
  return horizontalOverlap(candidate, placement, gap)
    && candidate.y < placement.y + placement.height + gap
    && candidate.y + candidate.height + gap > placement.y;
}

export function lowestOpenY(x: number, width: number, height: number, startY: number, placements: Rect[], gap: number) {
  let y = startY;
  for (let step = 0; step <= placements.length; step += 1) {
    const blockers = placements.filter((placement) => protectedOverlap({ x, y, width, height }, placement, gap));
    if (blockers.length === 0) return y;
    y = Math.min(...blockers.map((placement) => placement.y + placement.height + gap));
  }
  return y;
}

export const BAND_SPAN = 72;
/** This many centres may share a band of BAND_SPAN; a broad plane of seven or more footprints takes one more. */
export const bandCapacity = (densityColumns: number) => (densityColumns >= 7 ? 4 : 3);

/**
 * Whether adding a centre would put more than `capacity` centres within BAND_SPAN of each other,
 * forming a horizontal band. Built once per object from the placed centres; tested per candidate.
 */
export function horizontalBandTest(placements: Rect[], capacity: number) {
  const centres = placements.map((placement) => placement.y + placement.height / 2).sort((a, b) => a - b);
  for (let index = 0; index + capacity < centres.length; index += 1) {
    if (centres[index + capacity] - centres[index] < BAND_SPAN) return () => true;
  }
  return (centerY: number) => {
    // Only windows holding the new centre can be new bands. Read their endpoints as if the
    // centre were inserted, rather than allocating slices and a merged array for every candidate.
    let at = 0;
    while (at < centres.length && centres[at] < centerY) at += 1;
    for (let index = Math.max(0, at - capacity); index <= at && index + capacity <= centres.length; index += 1) {
      const first = index === at ? centerY : centres[index];
      const lastIndex = index + capacity;
      const last = lastIndex === at ? centerY : centres[lastIndex - 1];
      if (last - first < BAND_SPAN) return true;
    }
    return false;
  };
}

/** Layout constants shared by the solver, the field and the tests. */
export function layoutMetrics(containerWidth: number) {
  const safeWidth = Math.max(280, containerWidth);
  const gutter = clamp(16, safeWidth * .042, 64);
  const usableWidth = safeWidth - gutter * 2;
  const protectedGap = clamp(4, safeWidth * .005, 9);
  const targetCellWidth = clamp(184, safeWidth * .15, 198);
  // Phones get two footprints from 320px screens up (288px usable; Alex, 2026-12-05); only narrower screens stay a single stream.
  const minimumColumns = usableWidth >= 288 ? 2 : 1;
  const densityColumns = clamp(minimumColumns, Math.floor((usableWidth + protectedGap) / (targetCellWidth + protectedGap)), 8);
  const nominalWidth = (usableWidth - protectedGap * (densityColumns - 1)) / densityColumns;
  // Scattered cut-outs keep this far from the field's sides.
  const edge = clamp(6, safeWidth * .0125, 14);
  return { safeWidth, gutter, usableWidth, protectedGap, densityColumns, nominalWidth, edge };
}
