import type { DiffLine } from "~/features/browse/browse";

export const lineBg = { "+": "bg-add-bg", "-": "bg-del-bg", " ": "" };
export const numBg = {
  "+": "bg-add-strong text-add",
  "-": "bg-del-strong text-del",
  " ": "text-fg-subtle",
};
export const marker = { "+": "text-add", "-": "text-del", " ": "" };

// A removed line is commented on the old side. Added and context lines use the new side, so a comment
// lands on the same line in the inline and the side by side view.
export function anchor(l: DiffLine): { side: "old" | "new"; line: number } {
  return l.k === "-"
    ? { side: "old", line: l.o ?? 0 }
    : { side: "new", line: l.n ?? 0 };
}
