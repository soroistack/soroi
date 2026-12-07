import type { AnimateLayoutChanges } from "@dnd-kit/sortable";
import type { SyntheticEvent } from "react";
import type { Card, Lookups } from "~/features/issues/use-board-data";
import { defaultAnimateLayoutChanges, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { IssueCard } from "~/features/issues/components/IssueCard";

const CARD_EASING = "cubic-bezier(0.25, 0.46, 0.45, 0.94)";

// Cards also slide when they move for another reason (Alt+arrow, a live update).
const animateLayoutChanges: AnimateLayoutChanges = (args) =>
  args.isSorting || args.wasDragging ? defaultAnimateLayoutChanges(args) : true;

// A press on a picker button, or in a picker menu (React events bubble out of
// portals), must not start a drag.
function fromControl(e: SyntheticEvent) {
  const target = e.target as Element;
  return !e.currentTarget.contains(target) || target.closest("button") !== null;
}

export function SortableCard({
  card,
  lookup,
  viewerId,
  href,
  onOpen,
}: {
  card: Card;
  lookup: Lookups;
  viewerId: string;
  href: string;
  onOpen: () => void;
}) {
  const { setNodeRef, listeners, transform, transition, isDragging } =
    useSortable({
      id: card.id,
      animateLayoutChanges,
      transition: { duration: 200, easing: CARD_EASING },
    });
  const handlers = Object.fromEntries(
    Object.entries(listeners ?? {}).map(([name, listener]) => [
      name,
      (e: SyntheticEvent) => {
        if (!fromControl(e)) (listener as (e: SyntheticEvent) => void)(e);
      },
    ]),
  );
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? "rounded-control bg-raised/50" : undefined}
      {...handlers}
    >
      <div className={isDragging ? "invisible" : undefined}>
        <IssueCard
          card={card}
          lookup={lookup}
          viewerId={viewerId}
          href={href}
          onOpen={onOpen}
        />
      </div>
    </div>
  );
}
