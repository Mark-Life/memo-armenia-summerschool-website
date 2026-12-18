import assert from 'node:assert/strict';
import test from 'node:test';
import { demoFar, demoFrame, demoUnder, demoX, demoY, ease, flingStep, keywordSequence, railCopies, railCount, railOffset, railRows, railSpeed, throwSpeed, wheelDrag } from './rails.ts';

const close = (actual: number, expected: number, epsilon = 1e-9) => assert.ok(Math.abs(actual - expected) < epsilon, `${actual} != ${expected}`);

test('the keyword sequence repeats each word with a middle dot', () => {
  assert.equal(keywordSequence([{ textContent: ' раз ' }, { textContent: 'дом' }]), 'раз · дом · ');
  assert.equal(keywordSequence([]), '');
});

test('row speeds follow the row number in a three-step cycle', () => {
  close(railSpeed(0), 0.26);
  close(railSpeed(1), 0.30);
  close(railSpeed(2), 0.34);
  close(railSpeed(3), 0.26);
});

test('rows depend on screen width, screen height and a short window', () => {
  assert.equal(railRows(390, 844, false), 7);
  assert.equal(railRows(390, 700, false), 6);
  assert.equal(railRows(390, 844, true), 2);
  assert.equal(railRows(559, 844, false), 7);
  assert.equal(railRows(560, 844, false), 5);
  assert.equal(railRows(1599, 844, false), 5);
  assert.equal(railRows(1600, 844, false), 4);
  assert.equal(railRows(2199, 844, false), 4);
  assert.equal(railRows(2200, 844, false), 3);
});

test('row count and copies never leave a gap or repeat a word beside itself', () => {
  assert.equal(railCount(390, 900, 7), 2);
  assert.equal(railCount(390, 100, 7), 1);
  assert.equal(railCount(390, 10000, 7), 7);
  assert.equal(railCopies(390, 0, 900), 2);
  assert.equal(railCopies(390, 600, 900), 3);
});

test('rail offsets start staggered, follow scroll without a scroll timeline, and wrap around one loop', () => {
  close(railOffset(0, 5, 1000, 100, 0, 0, false), -26);
  close(railOffset(1, 5, 1000, 100, 0, 0, false), -230);
  assert.equal(railOffset(0, 5, 1000, 10000, 0, 0, true), -0);
  assert.equal(railOffset(0, 2, 1000, 0, 1250, 0, true), -750);
  assert.equal(railOffset(0, 2, 1000, 0, -250, 0, true), -250);
  close(railOffset(2, 4, 800, 0, 0, 0, true), -400);
});

test('the demonstration mark is placed between the nearest rows and plays once', () => {
  close(ease(0), 0);
  close(ease(0.25), 0.0625);
  close(ease(0.5), 0.5);
  close(ease(1), 1);

  assert.equal(demoFar(100), -48);
  assert.equal(demoFar(400), -48);
  assert.equal(demoFar(1000), -96);

  assert.equal(demoUnder(undefined, 0, 5, 10), 3);
  assert.equal(demoUnder(12, 0, 5, 10), 1);
  assert.equal(demoUnder(-50, 0, 5, 10), 1);
  assert.equal(demoUnder(999, 0, 5, 10), 4);

  assert.equal(demoX(undefined, 0, 1000, 40), 620);
  assert.equal(demoX(500, 0, 1000, 40), 464);
  assert.equal(demoX(0, 0, 1000, 40), 200);
  assert.equal(demoX(10000, 0, 1000, 40), 900);

  close(demoY(1, 20, 1, 16, 14), 7);
  close(demoY(3, 20, 2, 16, 14), 42.4);

  const start = demoFrame(0, -100);
  assert.equal(start.pressing, 0);
  assert.equal(start.dragging, 0);
  assert.equal(start.leaving, 0);
  close(start.shown, 0);
  assert.equal(start.opacity, 0);
  assert.equal(start.scale, 1.15);
  const hold = demoFrame(260, -100);
  assert.equal(hold.pressing, 1);
  assert.equal(hold.dragging, 0);
  assert.equal(hold.opacity, 1);
  close(hold.scale, 1);
  const end = demoFrame(1420, -100);
  close(end.leaving, 1);
  close(end.shown, -114);
  assert.equal(end.opacity, 0);
  close(end.scale, 1);
});

test('a trackpad swipe and a finger throw move the rows', () => {
  assert.equal(wheelDrag(30, false), 30);
  assert.equal(wheelDrag(30, true), 480);

  const step = flingStep(1, 325);
  close(step.move, 325);
  close(step.velocity, Math.exp(-1));

  assert.equal(throwSpeed([[1000, 100], [1050, 150], [1100, 250]], 1100), 1.5);
  assert.equal(throwSpeed([[0, 0], [10, 100]], 10), 4);
  assert.equal(throwSpeed([[0, 0], [10, -100]], 10), -4);
  assert.equal(throwSpeed([[0, 0], [200, 100]], 200), null);
  assert.equal(throwSpeed([[0, 0], [0, 100]], 0), null);
  assert.equal(throwSpeed([[0, 0], [50, 5]], 50), null);
});
