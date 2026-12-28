import type { ReactNode } from "react";
import type { Card, State } from "~/features/issues/use-board-data";
import { IssueCard } from "~/features/issues/components/IssueCard";
import { StateIcon } from "~/features/issues/components/StateIcon";
import { demoLookup } from "~/features/landing/demo-workspace";
import { Icon } from "~/ui/Icon";

// A board column with a slot for the new issue. The slot comes after `before` cards.
export function HeroColumn({
  state,
  cards,
  before,
  here,
  slot,
}: {
  state: State;
  cards: Card[];
  before: number;
  here: boolean;
  slot: ReactNode;
}) {
  const show = (card: Card) => (
    <IssueCard
      key={card.id}
      card={card}
      lookup={demoLookup}
      viewerId=""
      href="#app"
    />
  );
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex h-8 items-center gap-2 px-1">
        <span
          key={String(here)}
          className={here ? "issues-arrive inline-flex" : "inline-flex"}
        >
          <StateIcon kind={state.kind} tone={state.tone} />
        </span>
        <span className="text-sm font-semibold">{state.name}</span>
        <span className="text-fg-subtle font-mono text-xs tabular-nums">
          {cards.length + (here ? 1 : 0)}
        </span>
        <Icon name="plus" className="text-fg-subtle mr-1 ml-auto size-3.5" />
      </div>
      <div className="issues-well rounded-panel flex flex-1 flex-col gap-2 p-1.5">
        {cards.slice(0, before).map(show)}
        {slot}
        {cards.slice(before).map(show)}
      </div>
    </div>
  );
}
