import type {
  CollisionDetection,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
} from "@dnd-kit/core";
import type { CardMove, Columns } from "~/features/issues/board-order";
import { useRef, useState } from "react";
import {
  closestCenter,
  MeasuringStrategy,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { columnOf, dropMove, moveAcross } from "~/features/issues/board-order";

interface Drag {
  activeId: string | null;
  items: Columns;
  start: Columns;
  board: unknown;
}

export function useBoardDrag({
  base,
  board,
  collapsed,
  onMove,
}: {
  base: Columns;
  board: unknown;
  collapsed: (columnId: string) => boolean;
  onMove: (move: CardMove) => void;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const lastOver = useRef<string | null>(null);
  const sensors = useSensors(
    // A short move starts a drag, so a click still opens the issue.
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
  );
  // After a drop the board keeps the dropped order until new board data arrives.
  // Without this the card jumps back for a frame before the optimistic update.
  const current =
    drag && (drag.activeId !== null || drag.board === board) ? drag : null;
  const items = current?.items ?? base;

  // The column under the pointer wins. Inside it, the nearest card is the target.
  const collisionDetection: CollisionDetection = (args) => {
    const columnId = pointerWithin(args)
      .map((hit) => columnOf(items, String(hit.id)))
      .find(Boolean);
    if (!columnId) return lastOver.current ? [{ id: lastOver.current }] : [];
    const ids = items[columnId] ?? [];
    const hits =
      collapsed(columnId) || ids.length === 0
        ? []
        : closestCenter({
            ...args,
            droppableContainers: args.droppableContainers.filter((c) =>
              ids.includes(String(c.id)),
            ),
          });
    const id = hits[0] ? String(hits[0].id) : columnId;
    lastOver.current = id;
    return [{ id }];
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    lastOver.current = null;
    setDrag({ activeId: String(active.id), items: base, start: base, board });
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const id = String(active.id);
    const overId = String(over.id);
    setDrag((d) => {
      if (!d) return d;
      const to = columnOf(d.items, overId);
      if (!to || to === columnOf(d.items, id) || collapsed(to)) return d;
      const target = d.items[to] ?? [];
      const overIndex = target.indexOf(overId);
      const dragged = active.rect.current.translated;
      const below =
        dragged !== null &&
        dragged.top + dragged.height / 2 > over.rect.top + over.rect.height / 2;
      const index =
        overIndex === -1 ? target.length : overIndex + (below ? 1 : 0);
      return { ...d, items: moveAcross(d.items, id, to, index) };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const drop =
      drag && over
        ? dropMove({
            items: drag.items,
            start: drag.start,
            id: String(active.id),
            overId: String(over.id),
            collapsed,
          })
        : null;
    if (!drag || !drop) {
      setDrag(null);
      return;
    }
    setDrag({ activeId: null, items: drop.items, start: drag.start, board });
    onMove(drop.move);
  };

  return {
    items,
    activeId: current?.activeId ?? null,
    context: {
      sensors,
      collisionDetection,
      measuring: { droppable: { strategy: MeasuringStrategy.Always } },
      onDragStart,
      onDragOver,
      onDragEnd,
      onDragCancel: () => setDrag(null),
    },
  };
}
