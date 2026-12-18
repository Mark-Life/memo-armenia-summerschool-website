import assert from 'node:assert/strict';
import test from 'node:test';
import { solveJustifiedLayout } from './justified-rows.ts';

const rowInput = { beside: false, width: 1167.5, gap: 20, target: 0, screen: 675, column: 900 };

test('a row of five photos is pinned', () => {
  assert.deepEqual(solveJustifiedLayout({
    ratios: [1.5, 0.8, 2.2, 1.0, 1.3],
    ...rowInput,
  }), [
    { index: 0, marginRight: '', width: '375.83px', imageHeight: '250.55px', sizes: '376px' },
    { index: 1, marginRight: '', width: '200.44px', imageHeight: '250.55px', sizes: '201px' },
    { index: 2, marginRight: '', width: '551.22px', imageHeight: '250.55px', sizes: '552px' },
    { index: 3, marginRight: '', width: '410.96px', imageHeight: '410.96px', sizes: '411px' },
    { index: 4, marginRight: '', width: '534.24px', imageHeight: '410.96px', sizes: '535px' },
  ]);
});

test('a row that stops short keeps its room above the next row', () => {
  const placements = solveJustifiedLayout({
    ratios: [2, 0.5, 4, 2, 4, 0.5],
    beside: false,
    width: 1200,
    gap: 20,
    target: 0,
    screen: 900,
    column: 800,
  });
  assert.equal(placements.length, 6);
  assert.deepEqual(placements.map(({ index, marginRight }) => [index, marginRight]), [
    [0, ''], [1, '124px'], [2, ''], [3, ''], [4, ''], [5, ''],
  ]);
  assert.deepEqual(placements.map(({ width, imageHeight }) => [width, imageHeight]), [
    ['844.8px', '422.4px'],
    ['211.2px', '422.4px'],
    ['1200px', '300px'],
    ['393.33px', '196.66px'],
    ['786.66px', '196.66px'],
    ['211.2px', '422.4px'],
  ]);
});

test('photos beside the texts fit more rows, up to four in each, to reach the texts height', () => {
  const input = { ratios: [1.2, 0.9, 1.6, 0.8, 1.1], beside: true, width: 400, gap: 16, target: 900, screen: 600, column: 400 };
  const placements = solveJustifiedLayout(input);
  assert.equal(placements.length, 5);
  const rows = new Map<string, number[]>();
  for (const placement of placements) rows.set(placement.imageHeight, [...(rows.get(placement.imageHeight) ?? []), placement.index]);
  for (const indexes of rows.values()) assert.ok(indexes.length <= 4);
  assert.ok(rows.size >= 2);
  assert.ok(placements.every(({ width, imageHeight }) => parseFloat(width) > 0 && parseFloat(imageHeight) > 0));
});

test('a lone photo is as wide as the texts column and never taller than the screen', () => {
  assert.deepEqual(solveJustifiedLayout({ ratios: [1], beside: false, width: 1200, gap: 20, target: 0, screen: 675, column: 400 }), [
    { index: 0, marginRight: '', width: '400px', imageHeight: '400px', sizes: '400px' },
  ]);
  assert.deepEqual(solveJustifiedLayout({ ratios: [1], beside: false, width: 1200, gap: 20, target: 0, screen: 300, column: 400 }), [
    { index: 0, marginRight: '', width: '300px', imageHeight: '300px', sizes: '300px' },
  ]);
});

test('fourteen photos are laid out, fifteen are left to the stylesheet', () => {
  const ratios = Array.from({ length: 14 }, (_, index) => 0.8 + (index % 4) * 0.3);
  assert.equal(solveJustifiedLayout({ ratios, ...rowInput }).length, 14);
  assert.deepEqual(solveJustifiedLayout({ ratios: Array.from({ length: 15 }, () => 1), ...rowInput }), []);
  assert.deepEqual(solveJustifiedLayout({ ratios: [], ...rowInput }), []);
});
