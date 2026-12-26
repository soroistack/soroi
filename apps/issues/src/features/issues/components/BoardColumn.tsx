import type { Card, Lookups, State } from "~/features/issues/use-board-data";
import { useMemo, useRef } from "react";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { SortableCard } from "~/features/issues/components/SortableCard";
import { StateIcon } from "~/features/issues/components/StateIcon";
import { Icon } from "~/ui/Icon";

export function BoardColumn({
  state,
  cards,
  lookup,
  viewerId,
  collapsed,
  onToggle,
  targeted,
  onOpen,
  onAdd,
}: {
  state: State;
  cards: Card[];
  lookup: Lookups;
  viewerId: string;
  collapsed: boolean;
  onToggle: () => void;
  targeted: boolean;
  onOpen: (identifier: string) => void;
  onAdd: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: state.id });
  // dnd-kit turns off the slide animation for one frame when this list is a new
  // array. A new array on every render made passed cards snap into place.
  const ids = useMemo(() => cards.map((c) => c.id), [cards]);
  // A column that opens grows the board. Scroll it into view, or the board can jump past it.
  const opened = useRef(false);
  if (collapsed) {
    return (
      <section aria-label={state.name} className="flex shrink-0 snap-start">
        <button
          type="button"
          onClick={() => {
            opened.current = true;
            onToggle();
          }}
          aria-expanded={false}
          aria-label={`Show ${state.name}, ${cards.length} issues`}
          title={`Show ${state.name}`}
          ref={setNodeRef}
          className={`rounded-panel hover:bg-raised/60 flex w-11 cursor-pointer flex-col items-center gap-3 py-2.5 transition-colors ${isOver ? "bg-accent/10" : "bg-raised/25"}`}
        >
          <StateIcon kind={state.kind} tone={state.tone} />
          <span className="text-fg-subtle font-mono text-xs tabular-nums">
            {cards.length}
          </span>
          <span className="text-sm font-semibold [writing-mode:vertical-rl]">
            {state.name}
          </span>
        </button>
      </section>
    );
  }
  // contain-paint lets the browser handle each column on its own. Without it, every frame
  // of a drag compares all cards on the board, which takes over 100 ms.
  return (
    <section
      ref={(el) => {
        if (!el || !opened.current) return;
        opened.current = false;
        el.scrollIntoView({ inline: "nearest", block: "nearest" });
      }}
      aria-label={state.name}
      data-column-id={state.id}
      className="flex w-80 shrink-0 snap-start flex-col gap-2 sm:w-85"
    >
      <header className="flex h-8 items-center gap-2 px-1">
        <StateIcon kind={state.kind} tone={state.tone} />
        <h2 className="text-sm font-semibold">
          {state.kind === "backlog" ? (
            <button
              type="button"
              onClick={onToggle}
              aria-expanded
              title={`Hide ${state.name}`}
              className="rounded-chip hover:bg-raised -mx-1 cursor-pointer px-1 transition-colors"
            >
              {state.name}
            </button>
          ) : (
            state.name
          )}
        </h2>
        <span className="text-fg-subtle font-mono text-xs tabular-nums">
          {cards.length}
        </span>
        <button
          type="button"
          onClick={onAdd}
          aria-label={`New issue in ${state.name}`}
          className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg ml-auto grid size-7 cursor-pointer place-items-center transition-colors"
        >
          <Icon name="plus" className="size-3.5" />
        </button>
      </header>
      <SortableContext
        id={state.id}
        items={ids}
        strategy={verticalListSortingStrategy}
      >
        <div
          ref={setNodeRef}
          className={`rounded-panel flex min-h-40 flex-1 flex-col gap-2 overflow-y-auto p-1.5 transition-colors contain-paint ${targeted ? "bg-column-target" : "bg-column"}`}
        >
          {cards.map((card) => (
            <SortableCard
              key={card.id}
              card={card}
              lookup={lookup}
              viewerId={viewerId}
              onOpen={onOpen}
            />
          ))}
          {cards.length === 0 && (
            <p className="text-fg-subtle px-2 py-6 text-center text-xs">
              No issues
            </p>
          )}
        </div>
      </SortableContext>
    </section>
  );
}
