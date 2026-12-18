import assert from 'node:assert/strict';
import test from 'node:test';
import { balancedGrid } from './project-related.ts';

test('a last row of one tile is balanced over as many columns as it needs', () => {
  assert.deepEqual(balancedGrid(7, 6), { columns: 6, balanced: 4 });
  assert.deepEqual(balancedGrid(5, 4), { columns: 4, balanced: 3 });
  assert.deepEqual(balancedGrid(4, 3), { columns: 3, balanced: 2 });
});

test('full rows and rows of several tiles keep their columns', () => {
  assert.equal(balancedGrid(4, 4), null);
  assert.equal(balancedGrid(5, 6), null);
  assert.equal(balancedGrid(8, 3), null);
  assert.equal(balancedGrid(6, 3), null);
  assert.equal(balancedGrid(0, 1), null);
});
