export type History<T> = {
  past: T[];
  now: T;
  future: T[];
  startedAt: number;
  editedAt: number;
};

const PAUSE_MS = 700;
const LONGEST_MS = 4000;
const MAX_STEPS = 100;

export function startHistory<T>(now: T): History<T> {
  return { past: [], now, future: [], startedAt: 0, editedAt: 0 };
}

export function record<T>(history: History<T>, now: T, at: number): History<T> {
  const sameStep =
    history.past.length > 0 &&
    at - history.editedAt < PAUSE_MS &&
    at - history.startedAt < LONGEST_MS;
  return {
    past: sameStep
      ? history.past
      : [...history.past, history.now].slice(-MAX_STEPS),
    now,
    future: [],
    startedAt: sameStep ? history.startedAt : at,
    editedAt: at,
  };
}

export function undo<T>(history: History<T>): History<T> {
  const now = history.past.at(-1);
  if (now === undefined) return history;
  return {
    past: history.past.slice(0, -1),
    now,
    future: [history.now, ...history.future],
    startedAt: 0,
    editedAt: 0,
  };
}

export function redo<T>(history: History<T>): History<T> {
  const [now, ...future] = history.future;
  if (now === undefined) return history;
  return {
    past: [...history.past, history.now],
    now,
    future,
    startedAt: 0,
    editedAt: 0,
  };
}

export function cursorAfter(from: string, to: string) {
  const shorter = Math.min(from.length, to.length);
  let before = 0;
  while (before < shorter && from[before] === to[before]) before++;
  let after = 0;
  while (
    after < shorter - before &&
    from[from.length - 1 - after] === to[to.length - 1 - after]
  )
    after++;
  return to.length - after;
}
