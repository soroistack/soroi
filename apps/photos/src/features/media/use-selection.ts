import { useRef, useState } from "react";

export type Selection = {
  ids: Set<string>;
  active: boolean;
  toggle: (id: string, range: boolean) => void;
  setMany: (ids: string[], on: boolean) => void;
  clear: () => void;
};

// Shift-click selects everything between the last clicked photo and this one, in grid order.
export function useSelection(order: string[]): Selection {
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  const anchor = useRef<string | null>(null);

  function toggle(id: string, range: boolean) {
    setIds((current) => {
      const next = new Set(current);
      const from = anchor.current ? order.indexOf(anchor.current) : -1;
      const to = order.indexOf(id);
      if (range && from !== -1 && to !== -1) {
        const [start, end] = from < to ? [from, to] : [to, from];
        for (const key of order.slice(start, end + 1)) next.add(key);
      } else if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    anchor.current = id;
  }

  function setMany(list: string[], on: boolean) {
    setIds((current) => {
      const next = new Set(current);
      for (const id of list) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  return {
    ids,
    active: ids.size > 0,
    toggle,
    setMany,
    clear: () => {
      anchor.current = null;
      setIds(new Set());
    },
  };
}
