import type { Area } from "~/features/formulas/address";
import type { Picked } from "~/features/grid/selection";
import { tokenize } from "~/features/formulas/tokens";
import { livePick } from "~/features/grid/selection";

export type RefArea = Area & { key: number; color: number; live: boolean };

/**
 * The cells and ranges on this tab that the formula being typed points at, each with a colour index.
 * The live one is the reference a tap or drag just put in, as in the web app's RefBoxes.
 */
export function refAreas(
  text: string,
  picked: Picked | null,
  tabName: string,
  rowCount: number,
  colCount: number,
): RefArea[] {
  if (!text.startsWith("=")) return [];
  let tokens: ReturnType<typeof tokenize>;
  try {
    tokens = tokenize(text.slice(1));
  } catch {
    // Half-typed text, like an open quote. The boxes come back with the next key.
    return [];
  }
  const pick = livePick(text, picked);
  const out: RefArea[] = [];
  let index = 0;
  for (const token of tokens) {
    if (token.kind !== "ref") continue;
    const color = index++;
    if (
      token.sheet !== null &&
      token.sheet.toLowerCase() !== tabName.toLowerCase()
    )
      continue;
    const end = token.end ?? token.start;
    const top = Math.min(token.start.row ?? 0, end.row ?? rowCount - 1);
    const bottom = Math.min(
      Math.max(token.start.row ?? 0, end.row ?? rowCount - 1),
      rowCount - 1,
    );
    const left = Math.min(token.start.col, end.col);
    const right = Math.min(Math.max(token.start.col, end.col), colCount - 1);
    if (top >= rowCount || left >= colCount) continue;
    out.push({
      key: token.from,
      color,
      live: pick !== null && pick.at === token.from + 1,
      top,
      bottom,
      left,
      right,
    });
  }
  return out;
}
