import type { DragEvent } from "react";
import type { Card, Lookups, State } from "~/features/issues/use-board-data";
import { useRef, useState } from "react";
import { IssueCard } from "~/features/issues/components/IssueCard";
import { StateIcon } from "~/features/issues/components/StateIcon";
import { Icon } from "~/ui/Icon";

// The slot a dragged card would land in, counted among the other cards of the column.
function dropIndex(e: DragEvent<HTMLElement>, draggedId: string) {
  const cards = [
    ...e.currentTarget.querySelectorAll<HTMLElement>("[data-card-id]"),
  ].filter((el) => el.dataset.cardId !== draggedId);
  const index = cards.findIndex((el) => {
    const rect = el.getBoundingClientRect();
    return e.clientY < rect.top + rect.height / 2;
  });
  return index === -1 ? cards.length : index;
}

export function BoardColumn({
  state,
  cards,
  lookup,
  viewerId,
  collapsed,
  onToggle,
  draggedId,
  hrefOf,
  onOpen,
  onAdd,
  onDragStart,
  onDragEnd,
  onDrop,
}: {
  state: State;
  cards: Card[];
  lookup: Lookups;
  viewerId: string;
  collapsed: boolean;
  onToggle: () => void;
  draggedId: string | null;
  hrefOf: (card: Card) => string;
  onOpen: (card: Card) => void;
  onAdd: () => void;
  onDragStart: (card: Card) => void;
  onDragEnd: () => void;
  onDrop: (index: number) => void;
}) {
  const [slot, setSlot] = useState<number | null>(null);
  const others = draggedId ? cards.filter((c) => c.id !== draggedId) : cards;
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
          onDragOver={(e) => {
            if (!draggedId) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            if (slot === null) setSlot(0);
          }}
          onDragLeave={() => setSlot(null)}
          onDrop={(e) => {
            e.preventDefault();
            setSlot(null);
            if (draggedId) onDrop(0);
          }}
          className={`rounded-panel hover:bg-raised/60 flex w-11 cursor-pointer flex-col items-center gap-3 py-2.5 transition-colors ${slot !== null ? "bg-accent/10" : "bg-raised/25"}`}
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
  return (
    <section
      ref={(el) => {
        if (!el || !opened.current) return;
        opened.current = false;
        el.scrollIntoView({ inline: "nearest", block: "nearest" });
      }}
      aria-label={state.name}
      className="flex w-72 shrink-0 snap-start flex-col gap-2 sm:w-76"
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
      <div
        onDragOver={(e) => {
          if (!draggedId) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          const next = dropIndex(e, draggedId);
          if (next !== slot) setSlot(next);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            setSlot(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (!draggedId) return;
          onDrop(dropIndex(e, draggedId));
          setSlot(null);
        }}
        className={`rounded-panel flex min-h-40 flex-1 flex-col gap-2 p-1.5 transition-colors ${slot !== null ? "bg-accent/6" : "bg-raised/25"}`}
      >
        {cards.map((card) => {
          const dragging = card.id === draggedId;
          const index = dragging ? -1 : others.indexOf(card);
          return (
            <div key={card.id} className="flex flex-col gap-2">
              {slot === index && <DropLine />}
              <IssueCard
                card={card}
                lookup={lookup}
                viewerId={viewerId}
                href={hrefOf(card)}
                dragging={dragging}
                onOpen={() => onOpen(card)}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", card.identifier);
                  onDragStart(card);
                }}
                onDragEnd={() => {
                  setSlot(null);
                  onDragEnd();
                }}
              />
            </div>
          );
        })}
        {slot === others.length && <DropLine />}
        {cards.length === 0 && slot === null && (
          <p className="text-fg-subtle px-2 py-6 text-center text-xs">
            No issues
          </p>
        )}
      </div>
    </section>
  );
}

function DropLine() {
  return (
    <div
      aria-hidden
      className="bg-accent shadow-glow-accent h-0.5 rounded-full"
    />
  );
}
