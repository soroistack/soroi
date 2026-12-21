import type { CardMove, Columns } from "~/features/issues/board-order";
import { useEffect } from "react";
import { isArrowKey, keyMove } from "~/features/issues/board-order";

// A card that changes column mounts again and loses focus. This gives focus
// back to its link once it shows in the new column, and keeps the card in view.
function refocus(id: string, stateId: string, frames = 20) {
  requestAnimationFrame(() => {
    const card = document.querySelector(
      `[data-column-id="${stateId}"] [data-card-id="${id}"]`,
    );
    const link = card?.querySelector("a");
    if (link && document.activeElement !== link) link.focus();
    card?.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (frames > 0) refocus(id, stateId, frames - 1);
  });
}

// Alt+arrow keys move the focused card, like in Linear.
export function useCardKeyMoves({
  items,
  columns,
  onMove,
}: {
  items: Columns;
  columns: string[];
  onMove: (move: CardMove) => void;
}) {
  // effect: the keys work wherever focus is inside a card, so they listen on the document.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (!isArrowKey(e.key) || !(e.target instanceof Element)) return;
      const id =
        e.target.closest<HTMLElement>("[data-card-id]")?.dataset.cardId;
      if (!id) return;
      e.preventDefault();
      const move = keyMove(items, columns, id, e.key);
      if (!move) return;
      onMove(move);
      refocus(id, move.stateId);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
}
