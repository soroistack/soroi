import type { DragEvent } from "react";
import type { Card, Lookups, State } from "~/features/issues/use-board-data";
import { useState } from "react";
import { IssueCard } from "~/features/issues/components/IssueCard";
import { StateIcon } from "~/features/issues/components/StateIcon";
import { setTiltedDragImage } from "~/features/issues/components/tilted-drag-image";
import { Icon } from "~/ui/Icon";
import { toneBar } from "~/ui/tone-classes";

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
  return (
    <section
      aria-label={state.name}
      className="flex w-72 shrink-0 snap-start flex-col gap-3 sm:w-76"
    >
      <header className="flex h-8 items-center gap-2 px-1">
        <StateIcon kind={state.kind} tone={state.tone} />
        <h2 className="text-sm font-semibold">{state.name}</h2>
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
        className={`h-0.5 rounded-full ${toneBar[state.tone]} opacity-70`}
        aria-hidden
      />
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
                href={hrefOf(card)}
                dragging={dragging}
                onOpen={() => onOpen(card)}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", card.identifier);
                  setTiltedDragImage(e);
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
