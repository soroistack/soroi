import type { ThreadView } from "~/features/threads/server/service";
import type { ThreadChange } from "~/features/threads/thread-change";

export interface UndoStep {
  box: number;
  steps: { threads: ThreadView[]; change: ThreadChange }[];
}

const KEPT = 50;
const stack: UndoStep[] = [];

export function rememberUndo(step: UndoStep) {
  stack.push(step);
  if (stack.length > KEPT) stack.shift();
}

export const takeUndo = () => stack.pop();
