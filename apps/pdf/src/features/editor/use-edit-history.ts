import type { EditPlan } from "~/features/editing/edit-plan";
import { useCallback, useState } from "react";
import { emptyPlan } from "~/features/editing/edit-plan";

type History = { plan: EditPlan; past: EditPlan[]; future: EditPlan[] };

const LIMIT = 100;

/** The unsaved plan with undo and redo. Each `change` is one undo step. */
export function useEditHistory(pageCount: number) {
  const [history, setHistory] = useState<History>(() => ({
    plan: emptyPlan(pageCount),
    past: [],
    future: [],
  }));

  const change = useCallback((next: (plan: EditPlan) => EditPlan) => {
    setHistory((current) => {
      const plan = next(current.plan);
      if (plan === current.plan) return current;
      return {
        plan,
        past: [...current.past.slice(-LIMIT + 1), current.plan],
        future: [],
      };
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((current) => {
      const previous = current.past.at(-1);
      if (!previous) return current;
      return {
        plan: previous,
        past: current.past.slice(0, -1),
        future: [current.plan, ...current.future],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((current) => {
      const [next, ...rest] = current.future;
      if (!next) return current;
      return {
        plan: next,
        past: [...current.past, current.plan],
        future: rest,
      };
    });
  }, []);

  const reset = useCallback((count: number) => {
    setHistory({ plan: emptyPlan(count), past: [], future: [] });
  }, []);

  return {
    plan: history.plan,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    change,
    undo,
    redo,
    reset,
  };
}
