// Card ids per column id, in board order.
export type Columns = Record<string, string[]>;

export interface CardMove {
  id: string;
  stateId: string;
  beforeId: string | null;
  afterId: string | null;
}

export function columnOf(items: Columns, id: string) {
  if (id in items) return id;
  return Object.keys(items).find((key) => items[key]?.includes(id));
}

// Puts a card into another column while it is dragged over it.
export function moveAcross(
  items: Columns,
  id: string,
  to: string,
  index: number,
): Columns {
  const from = columnOf(items, id);
  if (!from || from === to) return items;
  const target = items[to] ?? [];
  return {
    ...items,
    [from]: (items[from] ?? []).filter((x) => x !== id),
    [to]: [...target.slice(0, index), id, ...target.slice(index)],
  };
}

// The final order and the move to save when a card is dropped on `overId`.
// A drop on a collapsed column puts the card on top. Returns null when nothing changed.
export function dropMove({
  items,
  start,
  id,
  overId,
  collapsed,
}: {
  items: Columns;
  start: Columns;
  id: string;
  overId: string;
  collapsed: (columnId: string) => boolean;
}): { items: Columns; move: CardMove } | null {
  const to = columnOf(items, overId);
  if (!to) return null;
  const current = items[to] ?? [];
  let list = collapsed(to)
    ? [id, ...current.filter((x) => x !== id)]
    : [...current];
  const from = list.indexOf(id);
  const target = list.indexOf(overId);
  if (from !== -1 && target !== -1 && target !== from) {
    list.splice(from, 1);
    list.splice(target, 0, id);
  }
  if (!list.includes(id)) list = [...list, id];
  const index = list.indexOf(id);
  if (columnOf(start, id) === to && start[to]?.indexOf(id) === index)
    return null;
  return {
    items: Object.fromEntries(
      Object.entries(items).map(([key, ids]) => [
        key,
        key === to ? list : ids.filter((x) => x !== id),
      ]),
    ),
    move: {
      id,
      stateId: to,
      beforeId: list[index - 1] ?? null,
      afterId: list[index + 1] ?? null,
    },
  };
}

const steps = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
} as const;

export type ArrowKey = keyof typeof steps;

export function isArrowKey(key: string): key is ArrowKey {
  return key in steps;
}

// Alt+arrow moves: up and down inside the column, left and right to the
// next open column at the same height. Returns null at an edge.
export function keyMove(
  items: Columns,
  columns: string[],
  id: string,
  key: ArrowKey,
): CardMove | null {
  const from = columnOf(items, id);
  if (!from || !columns.includes(from)) return null;
  const [dx, dy] = steps[key];
  const list = items[from] ?? [];
  const index = list.indexOf(id);
  if (dy !== 0) {
    const others = list.filter((x) => x !== id);
    const next = index + dy;
    if (next < 0 || next > others.length) return null;
    return {
      id,
      stateId: from,
      beforeId: others[next - 1] ?? null,
      afterId: others[next] ?? null,
    };
  }
  const to = columns[columns.indexOf(from) + dx];
  if (!to) return null;
  const target = items[to] ?? [];
  const at = Math.min(index, target.length);
  return {
    id,
    stateId: to,
    beforeId: target[at - 1] ?? null,
    afterId: target[at] ?? null,
  };
}
