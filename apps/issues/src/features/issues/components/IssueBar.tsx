import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Icon } from "~/ui/Icon";

const crumbClasses =
  "rounded-chip hover:bg-raised hover:text-fg flex h-8 items-center px-2 transition-colors";

export function IssueBar({
  team,
  identifier,
  onBack,
  children,
}: {
  team: { key: string; name: string } | undefined;
  identifier: string;
  onBack: () => void;
  children?: ReactNode;
}) {
  return (
    <header className="flex h-9 items-center gap-1 select-none">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to the board"
        title="Back to the board (Esc)"
        className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center transition-colors"
      >
        <Icon name="back" />
      </button>
      <nav aria-label="Breadcrumb" className="flex items-center gap-0.5">
        {team && (
          <>
            <Link
              to="/"
              search={{ team: team.key }}
              className={`${crumbClasses} text-fg-muted text-sm`}
            >
              {team.name}
            </Link>
            <Icon name="arrow" className="text-fg-subtle size-3" />
          </>
        )}
        <Link
          to="/issue/$ref"
          params={{ ref: identifier }}
          aria-current="page"
          className={`${crumbClasses} text-fg font-mono text-sm`}
        >
          {identifier}
        </Link>
      </nav>
      <div className="ml-auto flex items-center gap-1">{children}</div>
    </header>
  );
}
