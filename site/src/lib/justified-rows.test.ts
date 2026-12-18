import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseRows, planCost, type ChosenRow, type RowInput } from './justified-rows.ts';

const shapes = [1.5, 0.67, 1, 2.25, 0.8, 1.33];
const makeInput = (count: number, overrides: Partial<RowInput> = {}): RowInput => {
  const width = 1000;
  return {
    ratios: Array.from({ length: count }, (_, index) => shapes[index % shapes.length]),
    width,
    gap: 16,
    beside: false,
    target: 0,
    ideal: 260,
    narrowest: 160,
    tallest: 416,
    column: width,
    screen: 900,
    ...overrides,
  };
};

const assertCoversInOrder = (rows: readonly ChosenRow[], count: number, most: number) => {
  let next = 0;
  for (const row of rows) {
    assert.equal(row.start, next);
    assert.ok(row.end > row.start);
    assert.ok(row.end - row.start <= most);
    assert.ok(row.height > 0);
    next = row.end;
  }
  assert.equal(next, count);
};

const allPartitions = (count: number, most: number, start = 0, prefix: Array<{ start: number; end: number }> = []): Array<Array<{ start: number; end: number }>> => {
  if (start === count) return [prefix];
  const out: Array<Array<{ start: number; end: number }>> = [];
  for (let end = start + 1; end <= Math.min(count, start + most); end += 1) {
    out.push(...allPartitions(count, most, end, [...prefix, { start, end }]));
  }
  return out;
};

test('no photos means no plan; one photo is one row, capped only by the screen and column', () => {
  assert.equal(chooseRows(makeInput(0)), null);
  const one = chooseRows(makeInput(1, { ratios: [0.5], width: 1200, tallest: Infinity, column: 600, screen: 600 }));
  assert.ok(one);
  assertCoversInOrder(one.rows, 1, 5);
  assert.ok(one.rows[0].height <= 600);
});

test('more than fourteen process photos still lay out in justified rows that fill the width', () => {
  for (const count of [15, 17, 25]) {
    const input = makeInput(count);
    const plan = chooseRows(input);
    assert.ok(plan, `${count} photos`);
    assertCoversInOrder(plan.rows, count, 5);
    assert.ok(Math.abs(plan.cost - planCost(input, plan.rows)) < 1e-9);
    for (const row of plan.rows) {
      assert.ok(row.height <= input.tallest + 1e-9);
      const used = input.ratios.slice(row.start, row.end).reduce((sum, ratio) => sum + row.height * ratio, 0) + input.gap * (row.end - row.start - 1);
      assert.ok(used <= input.width + 0.01, `row ${row.start}-${row.end} is wider than the list`);
      if (row.height < input.tallest - 1e-9) {
        assert.ok(Math.abs(used - input.width) < 0.01, `row ${row.start}-${row.end} stops short without being capped`);
      }
    }
  }
});

test('the fast search picks the best rows for many process photos', () => {
  const input = makeInput(15);
  const plan = chooseRows(input)!;
  const best = Math.min(...allPartitions(15, 5).map((rows) => planCost(input, rows)));
  assert.ok(Math.abs(plan.cost - best) < 1e-9, `${plan.cost} vs ${best}`);
});

test('more than fourteen photos beside the texts still lay out in rows of at most four', () => {
  const input = makeInput(17, {
    beside: true,
    width: 600,
    gap: 20,
    target: 900,
    ideal: Math.min(300, Math.max(150, 600 * 0.42)),
    narrowest: 180,
    tallest: Infinity,
    column: 600,
    screen: 900,
  });
  const plan = chooseRows(input);
  assert.ok(plan);
  assertCoversInOrder(plan.rows, 17, 4);
  assert.ok(Math.abs(plan.cost - planCost(input, plan.rows)) < 1e-9);
  const chunks = [0, 4, 8, 12, 17].slice(1).map((end, index) => ({ start: [0, 4, 8, 12][index], end }));
  assert.ok(plan.cost <= planCost(input, chunks) + 1e-9, 'no better than cutting every four photos');
});

test('the layout is deterministic and repeats the same plan for the same input', () => {
  const input = makeInput(19);
  assert.deepEqual(chooseRows(input), chooseRows(input));
});
