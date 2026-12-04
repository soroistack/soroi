import type { Card, Lookups } from "~/features/issues/use-board-data";
import { IssueBar } from "~/features/issues/components/IssueBar";

// Shown while the issue loads, from the card the board already has.
export function IssuePreview({
  issueRef,
  card,
  lookup,
  onBack,
}: {
  issueRef: string;
  card: Card | undefined;
  lookup: Lookups;
  onBack: () => void;
}) {
  const team = card ? lookup.team.get(card.teamId) : undefined;
  return (
    <>
      <IssueBar
        teamName={team?.name}
        identifier={card?.identifier ?? issueRef}
        onBack={onBack}
      />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-10">
        <p className="font-display mx-auto w-full max-w-3xl min-w-0 flex-1 text-2xl leading-tight font-medium tracking-tight">
          {card?.title}
        </p>
        <div className="bg-raised/40 rounded-panel order-first h-72 shrink-0 lg:order-none lg:w-72" />
      </div>
    </>
  );
}
