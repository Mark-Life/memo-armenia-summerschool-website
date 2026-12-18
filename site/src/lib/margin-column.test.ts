import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseOverflow, noteLineTop, SHRINK_STEPS, shrinkChain, settleStack } from './margin-column.ts';

test('a stack keeps its own tops when it has room, and pushes entries down by the gap between', () => {
  const stack = [
    { want: 0, low: 0, height: 50, top: 0 },
    { want: 40, low: 0, height: 50, top: 0 },
    { want: 100, low: 0, height: 30, top: 0 },
  ];
  assert.deepEqual(settleStack(stack, 200, 10), { over: 0, from: -1 });
  assert.deepEqual(stack.map(({ top }) => top), [0, 60, 120]);
});

test('a stack that runs past its limit moves up from the end and reports how far the worst entry went', () => {
  const stack = [
    { want: 0, low: 0, height: 60, top: 0 },
    { want: 100, low: 0, height: 60, top: 0 },
  ];
  assert.deepEqual(settleStack(stack, 100, 10), { over: 30, from: 0 });
  assert.deepEqual(stack.map(({ top }) => top), [-30, 40]);
});

test('shrink takes a drawing first, then the photos, then the drawings again, down to their limits', () => {
  const drawing = { want: 0, low: 0, height: 120, top: 0, drawing: true, tall: 100, rest: 20, fit: 1 };
  const photo = { want: 0, low: 0, height: 120, top: 0, drawing: false, tall: 100, rest: 20, fit: 1 };
  assert.equal(shrinkChain([drawing, photo], 40), 0);
  assert.equal(drawing.fit, 0.6);
  assert.equal(drawing.height, 80);
  assert.equal(photo.fit, 1);

  const secondDrawing = { ...drawing, fit: 1, height: 120 };
  const secondPhoto = { ...photo };
  const left = shrinkChain([secondDrawing, secondPhoto], 110);
  assert.ok(Math.abs(left) < 1e-9);
  assert.ok(Math.abs(secondDrawing.fit - 0.3) < 1e-9);
  assert.equal(secondDrawing.height, 50);
  assert.ok(Math.abs(secondPhoto.fit - 0.6) < 1e-9);
  assert.equal(secondPhoto.height, 80);
});

test('shrink skips entries without a picture and keeps their fit', () => {
  const note = { want: 0, low: 0, height: 60, top: 0, drawing: false, tall: 0, rest: 60, fit: 1 };
  assert.equal(shrinkChain([note], 50), 50);
  assert.equal(note.fit, 1);
  assert.equal(SHRINK_STEPS.length, 3);
});

test('an overflow moves a guest first, then the tallest drawing, and only then a photo into the text', () => {
  const photo = { want: 0, low: 0, height: 80, top: 0, drawing: false, tall: 80, rest: 0, fit: 1 };
  const lowDrawing = { want: 0, low: 0, height: 90, top: 0, drawing: true, tall: 90, rest: 0, fit: 1 };
  const tallDrawing = { want: 0, low: 0, height: 120, top: 0, drawing: true, tall: 120, rest: 0, fit: 1 };
  const guest = { want: 0, low: 0, height: 70, top: 0, drawing: true, tall: 70, rest: 0, fit: 1, guest: true };
  assert.deepEqual(chooseOverflow([lowDrawing, tallDrawing, guest], [lowDrawing, tallDrawing]), { action: 'next', item: guest });
  assert.equal(chooseOverflow([lowDrawing, tallDrawing], [lowDrawing, tallDrawing]).item, tallDrawing);
  assert.equal(chooseOverflow([lowDrawing, tallDrawing], [lowDrawing, tallDrawing]).action, 'next');
  assert.deepEqual(chooseOverflow([photo], [photo]), { action: 'flow', item: photo });
});

test('a note stands at the line its sentence ends on', () => {
  assert.equal(noteLineTop([], { top: 12 }, 30), 12);
  assert.equal(noteLineTop([{ top: 10, height: 20 }, { top: 40, height: 20 }], { top: 0 }, 30), 35);
});

