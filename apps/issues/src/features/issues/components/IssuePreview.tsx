import type { Card, Lookups } from "~/features/issues/use-board-data";
import { Dialog } from "@base-ui/react/dialog";
import { Icon } from "~/ui/Icon";

export function IssuePreview({
  issueRef,
  card,
  lookup,
}: {
  issueRef: string;
  card: Card | undefined;
  lookup: Lookups;
}) {
  const team = card ? lookup.team.get(card.teamId) : undefined;
  return (
    <>
      <header className="border-line flex h-14 shrink-0 items-center gap-2 border-b px-4 sm:px-6">
        {team && (
          <>
            <span className="text-fg-muted text-sm">{team.name}</span>
            <Icon name="arrow" className="text-fg-subtle size-3" />
          </>
        )}
        <Dialog.Title className="font-mono text-sm">
          {card?.identifier ?? issueRef}
        </Dialog.Title>
      </header>
      <div className="flex flex-col gap-6 px-4 py-6 sm:px-6">
        <p className="font-display text-2xl leading-tight font-medium tracking-tight">
          {card?.title}
        </p>
      </div>
    </>
  );
}
