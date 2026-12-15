import test from 'node:test';
import assert from 'node:assert/strict';
import { phoneAt2x } from './density.ts';

test('a dense phone screen claims two thirds of the slot, so it takes the copy for 2×', () => {
  assert.equal(phoneAt2x('45vw'), '(max-width: 719px) and (min-resolution: 2.5dppx) calc(45vw * 2 / 3)');
  // A slot that is already a calc() is not nested in another one.
  assert.equal(phoneAt2x('calc(100vw - 2rem)'), '(max-width: 719px) and (min-resolution: 2.5dppx) calc((100vw - 2rem) * 2 / 3)');
});
