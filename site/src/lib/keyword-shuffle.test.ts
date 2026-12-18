import assert from 'node:assert/strict';
import test from 'node:test';
import { shuffleItems } from './keyword-shuffle.ts';

test('the shuffle swaps from the end down with the random values it is given', () => {
  const values = [0.5, 0.2, 0.9];
  let call = 0;
  assert.deepEqual(shuffleItems([1, 2, 3, 4], () => values[call++]), [4, 2, 1, 3]);
  assert.equal(call, 3);
});

test('the shuffle returns a new permutation and leaves the input alone', () => {
  const input = Object.freeze(['а', 'б', 'в', 'г', 'д']);
  const shuffled = shuffleItems(input, () => 0.4);
  assert.notEqual(shuffled, input);
  assert.deepEqual([...shuffled].sort(), [...input].sort());
  assert.deepEqual(input, ['а', 'б', 'в', 'г', 'д']);
});

test('zero or one item needs no random value', () => {
  let calls = 0;
  const random = () => { calls += 1; return 0.5; };
  assert.deepEqual(shuffleItems([], random), []);
  assert.deepEqual(shuffleItems(['один'], random), ['один']);
  assert.equal(calls, 0);
});
