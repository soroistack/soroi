import type { Columns } from "~/features/issues/board-order";
import { DndContext, DragOverlay } from "@dnd-kit/core";
import { BoardColumn } from "~/features/issues/components/BoardColumn";
import { IssueCard } from "~/features/issues/components/IssueCard";
import { useBoardData } from "~/features/issues/use-board-data";
import { useBoardDrag } from "~/features/issues/use-board-drag";
import { useCardKeyMoves } from "~/features/issues/use-card-key-moves";
import { useIssueMutations } from "~/features/issues/use-issue-mutations";

const SHOWN = ["todo", "done"];
const nothing = () => undefined;

// Two columns of the app's real board. Dragging, Alt and arrows, and the pickers all work.
export function DragDemo() {
  const { cards, lookup } = useBoardData();
  const { move } = useIssueMutations();
  const base: Columns = Object.fromEntries(
    SHOWN.map((id) => [
      id,
      cards.filter((c) => c.stateId === id).map((c) => c.id),
    ]),
  );
  const drag = useBoardDrag({
    base,
    board: cards,
    collapsed: () => false,
    onMove: (m) => move.mutate(m),
  });
  useCardKeyMoves({
    items: drag.items,
    columns: SHOWN,
    onMove: (m) => move.mutate(m),
  });
  const byId = new Map(cards.map((c) => [c.id, c]));
  const lifted = drag.activeId ? byId.get(drag.activeId) : undefined;
  return (
    <DndContext {...drag.context}>
      <div className="issues-try bg-raised/60 rounded-panel flex flex-col gap-3 p-3 sm:min-h-110 sm:flex-row">
        {SHOWN.map((id) => {
          const state = lookup.state.get(id);
          const inColumn = (drag.items[id] ?? []).flatMap(
            (cardId) => byId.get(cardId) ?? [],
          );
          return state ? (
            <BoardColumn
              key={id}
              state={state}
              cards={inColumn}
              lookup={lookup}
              viewerId=""
              collapsed={false}
              onToggle={nothing}
              targeted={inColumn.some((c) => c.id === drag.activeId)}
              onOpen={nothing}
              onAdd={nothing}
            />
          ) : null;
        })}
      </div>
      <DragOverlay>
        {lifted ? (
          <IssueCard
            card={lifted}
            lookup={lookup}
            viewerId=""
            href="#try"
            lifted
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
