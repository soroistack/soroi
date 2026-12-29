import type { Board } from "~/features/runs/tracks";

/** The board as the game reads it: how many drivers, your place and time or 0 0, then a line for each of the best. */
export function boardText(board: Board) {
  const you = board.you ?? { place: 0, timeMs: 0 };
  return [
    `${board.total}\t${you.place}\t${you.timeMs}`,
    ...board.top.map((row) => `${row.place}\t${row.timeMs}\t${row.name}`),
  ].join("\n");
}
