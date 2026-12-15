// A phone with a 3× screen takes the image a 2× screen would. At a phone's size and distance the extra pixels of a
// 3× copy do not show, and it weighs about twice as much. Used where a page has many pictures: FOUND's tiles, LOST's
// cut-outs and the longread's side photos. Runs in the browser too (collage-layout.ts), so it imports nothing.

/**
 * The `sizes` entry for an image that on a phone fills `slot` (a CSS length): on a dense phone screen it claims two
 * thirds of the slot, so the browser picks the copy for 2×. Put it after the entries for wider screens and right
 * before `slot` itself.
 */
export function phoneAt2x(slot: string): string {
  const length = slot.startsWith('calc(') ? slot.slice('calc'.length) : slot;
  return `(max-width: 719px) and (min-resolution: 2.5dppx) calc(${length} * 2 / 3)`;
}
