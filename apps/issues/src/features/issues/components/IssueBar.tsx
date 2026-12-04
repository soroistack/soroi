import type { ReactNode } from "react";
import { Icon } from "~/ui/Icon";

export function IssueBar({
  teamName,
  identifier,
  onBack,
  children,
}: {
  teamName: string | undefined;
  identifier: string;
  onBack: () => void;
  children?: ReactNode;
}) {
  return (
    <header className="flex h-9 items-center gap-2">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to the board"
        title="Back to the board (Esc)"
        className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center transition-colors"
      >
        <Icon name="back" />
      </button>
      {teamName && (
        <>
          <span className="text-fg-muted text-sm">{teamName}</span>
          <Icon name="arrow" className="text-fg-subtle size-3" />
        </>
      )}
      <h1 className="font-mono text-sm">{identifier}</h1>
      <div className="ml-auto flex items-center gap-1">{children}</div>
    </header>
  );
}
