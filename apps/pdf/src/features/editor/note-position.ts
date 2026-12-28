export const NOTE_BUBBLE_WIDTH = 240;

/** Moves a note's bubble sideways until it fits on its page. */
export function noteBubbleLeft(left: number, pageWidth: number) {
  return Math.max(0, Math.min(left, pageWidth - NOTE_BUBBLE_WIDTH));
}
