// Justified photo rows: choose where to cut a run of photos into rows so each row's photos share one height and keep
// their own proportions. Shared by JustifiedRows.astro (browser) and justified-rows.test.ts.
export interface RowInput {
  /** Photo width divided by its height, in display order. */
  ratios: readonly number[];
  /** Width and gap of the list, in CSS pixels. */
  width: number;
  gap: number;
  /** "beside": beside the texts; otherwise "row": across the page below them. */
  beside: boolean;
  /** Height of the texts beside the photos, or 0 when there are none to match. */
  target: number;
  ideal: number;
  narrowest: number;
  tallest: number;
  column: number;
  screen: number;
}

export interface ChosenRow {
  start: number;
  end: number;
  height: number;
}

export interface RowPlan {
  rows: ChosenRow[];
  cost: number;
}

interface Segment {
  filled: number;
  height: number;
  near: number;
  odd: number;
}

const EXHAUSTIVE_LIMIT = 14;
const HEIGHT_BUCKET = 1;

const maxRowLength = (beside: boolean) => (beside ? 4 : 5);

function segmentOf(input: RowInput, start: number, end: number): Segment {
  const length = end - start;
  let sum = 0;
  for (let index = start; index < end; index += 1) sum += input.ratios[index];
  const filled = (input.width - input.gap * (length - 1)) / sum;
  const cap = !input.beside && input.ratios.length === 1 ? Math.min(input.column / input.ratios[0], input.screen) : input.tallest;
  const height = Math.min(filled, cap);
  let narrow = 0;
  for (let index = start; index < end; index += 1) narrow += Math.max(0, input.narrowest - height * input.ratios[index]);
  const odd = Math.max(0, 110 - height) * 20 + narrow * 20 + Math.max(0, height - input.width * 1.05) * 2;
  return { filled, height, near: Math.abs(height - input.ideal), odd };
}

function rowPenalty(input: RowInput, segment: Segment, nonLast: boolean): number {
  const nearWeight = input.target ? 0.3 : 1;
  return nearWeight * segment.near + segment.odd + (nonLast ? (segment.filled - segment.height) * 4 : 0);
}

function exhaustivePlan(input: RowInput, segments: Segment[][]): RowPlan {
  const n = input.ratios.length;
  const most = maxRowLength(input.beside);
  let best: RowPlan | null = null;
  for (let mask = 0; mask < 1 << (n - 1); mask += 1) {
    const rows: ChosenRow[] = [];
    let start = 0;
    let tooLong = false;
    for (let index = 1; index <= n; index += 1) {
      if (index === n || (mask & (1 << (index - 1))) !== 0) {
        if (index - start > most) tooLong = true;
        rows.push({ start, end: index, height: segments[start][index].height });
        start = index;
      }
    }
    if (tooLong) continue;
    const heights = rows.map((row) => row.height);
    const total = heights.reduce((sum, height) => sum + height, 0) + input.gap * (rows.length - 1);
    let penalty = 0;
    rows.forEach((row, index) => {
      penalty += rowPenalty(input, segments[row.start][row.end], index < rows.length - 1);
    });
    const cost = (input.target ? Math.abs(total - input.target) : 0) + penalty;
    if (!best || cost < best.cost) best = { rows, cost };
  }
  return best!;
}

function noTargetPlan(input: RowInput, segments: Segment[][]): RowPlan {
  const n = input.ratios.length;
  const most = maxRowLength(input.beside);
  const mid: Array<{ cost: number; rows: ChosenRow[] } | undefined> = Array(n);
  mid[0] = { cost: 0, rows: [] };
  for (let end = 1; end < n; end += 1) {
    let best: { cost: number; rows: ChosenRow[] } | undefined;
    for (let length = 1; length <= most && length <= end; length += 1) {
      const start = end - length;
      const previous = mid[start];
      if (!previous) continue;
      const segment = segments[start][end];
      const cost = previous.cost + rowPenalty(input, segment, true);
      if (!best || cost < best.cost) {
        best = { cost, rows: [...previous.rows, { start, end, height: segment.height }] };
      }
    }
    mid[end] = best;
  }
  let best: RowPlan | undefined;
  for (let length = 1; length <= most && length <= n; length += 1) {
    const start = n - length;
    const previous = mid[start];
    if (!previous) continue;
    const segment = segments[start][n];
    const cost = previous.cost + rowPenalty(input, segment, false);
    if (!best || cost < best.cost) {
      best = { cost, rows: [...previous.rows, { start, end: n, height: segment.height }] };
    }
  }
  return best!;
}

interface TargetNode {
  penalty: number;
  sum: number;
  row: ChosenRow | null;
  prev: TargetNode | null;
}

function targetPlan(input: RowInput, segments: Segment[][]): RowPlan {
  const n = input.ratios.length;
  const most = maxRowLength(input.beside);
  const layers: Array<Map<number, TargetNode>> = Array.from({ length: n }, () => new Map());
  layers[0].set(0, { penalty: 0, sum: 0, row: null, prev: null });
  for (let end = 1; end < n; end += 1) {
    const layer = layers[end];
    for (let length = 1; length <= most && length <= end; length += 1) {
      const start = end - length;
      const segment = segments[start][end];
      const penalty = rowPenalty(input, segment, true);
      for (const previous of layers[start].values()) {
        const sum = previous.sum + segment.height + input.gap;
        const bucket = Math.round(sum / HEIGHT_BUCKET);
        const candidatePenalty = previous.penalty + penalty;
        const existing = layer.get(bucket);
        if (existing && existing.penalty <= candidatePenalty) continue;
        layer.set(bucket, { penalty: candidatePenalty, sum, row: { start, end, height: segment.height }, prev: previous });
      }
    }
  }
  let best: { cost: number; node: TargetNode; last: ChosenRow } | undefined;
  for (let length = 1; length <= most && length <= n; length += 1) {
    const start = n - length;
    const segment = segments[start][n];
    const penalty = rowPenalty(input, segment, false);
    for (const previous of layers[start].values()) {
      const total = previous.sum + segment.height;
      const cost = previous.penalty + penalty + Math.abs(total - input.target);
      if (!best || cost < best.cost) best = { cost, node: previous, last: { start, end: n, height: segment.height } };
    }
  }
  const rows: ChosenRow[] = [best!.last];
  for (let node: TargetNode | null = best!.node; node?.row; node = node.prev) rows.unshift(node.row);
  return { rows, cost: best!.cost };
}

export function chooseRows(input: RowInput): RowPlan | null {
  const n = input.ratios.length;
  if (n === 0) return null;
  const most = maxRowLength(input.beside);
  const segments: Segment[][] = Array.from({ length: n }, () => Array(n + 1));
  for (let start = 0; start < n; start += 1) {
    for (let end = start + 1; end <= n && end - start <= most; end += 1) {
      segments[start][end] = segmentOf(input, start, end);
    }
  }
  if (n <= EXHAUSTIVE_LIMIT) return exhaustivePlan(input, segments);
  return input.target ? targetPlan(input, segments) : noTargetPlan(input, segments);
}

export function planCost(input: RowInput, rows: readonly { start: number; end: number }[]): number {
  let total = input.gap * (rows.length - 1);
  let penalty = 0;
  rows.forEach((row, index) => {
    const segment = segmentOf(input, row.start, row.end);
    total += segment.height;
    penalty += rowPenalty(input, segment, index < rows.length - 1);
  });
  return (input.target ? Math.abs(total - input.target) : 0) + penalty;
}
