import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogueSizes, coverWidths, relatedSizes, tileSizes } from './tile-sizes.ts';

test('a tile asks for its zoomed square, a dense phone for two thirds of it', () => {
  assert.equal(
    tileSizes([[720, '20vw'], [400, 'calc(40vw - 8px)'], [0, '45vw']]),
    '(min-width: 720px) calc(20vw * 1.11), '
      + '(min-width: 400px) and (min-resolution: 2.5dppx) calc((40vw - 8px) * 1.11 * 2 / 3), (min-width: 400px) calc((40vw - 8px) * 1.11), '
      + '(min-resolution: 2.5dppx) calc(45vw * 1.11 * 2 / 3), calc(45vw * 1.11)',
  );
});

test('the grids start from the widest screen and end with the phone', () => {
  for (const sizes of [catalogueSizes, relatedSizes]) {
    const steps = [...sizes.matchAll(/\(min-width: (\d+)px\)/g)].map(([, width]) => Number(width));
    assert.deepEqual(steps, [...steps].sort((a, b) => b - a));
    assert.match(sizes, /, calc\([^,]+\)$/);
  }
});

test('a cover is cut no larger than the photo\'s shorter side', () => {
  assert.deepEqual(coverWidths(1600, 900), [240, 320, 400, 480, 600, 720]);
  assert.deepEqual(coverWidths(500, 700), [240, 320, 400, 480]);
  assert.deepEqual(coverWidths(200, 150), [150]);
});
