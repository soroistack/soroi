import type { IssueTab } from "~/features/issues/issue-tabs";
import { useRef } from "react";
import { focusFindField, useFindShortcut } from "@soroi/ui";
import { Link, useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

const segment =
  "rounded-chip flex h-8 items-center gap-1.5 px-3 text-sm text-fg-muted transition-colors hover:text-fg";
const segmentActive = "bg-raised text-fg";

export function InboxToolbar({
  counts,
  tab,
  query,
  environments,
  environment,
}: {
  counts: { new: number; regressed: number; resolved: number; ignored: number };
  tab: IssueTab;
  query?: string;
  environments: string[];
  environment?: string;
}) {
  const navigate = useNavigate();
  const searchBox = useRef<HTMLInputElement>(null);
  useFindShortcut(() => focusFindField(searchBox.current));
  const tabs = [
    {
      id: "inbox" as const,
      label: "Inbox",
      count: counts.new + counts.regressed,
    },
    { id: "resolved" as const, label: "Resolved", count: counts.resolved },
    { id: "ignored" as const, label: "Ignored", count: counts.ignored },
  ];

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="rounded-control bg-surface flex items-center gap-0.5 p-1">
        {tabs.map((item) => (
          <Link
            key={item.id}
            to="."
            search={{
              q: query,
              tab: item.id === "inbox" ? undefined : item.id,
              env: environment,
            }}
            className={cn(segment, tab === item.id && segmentActive)}
          >
            {item.label}
            <span className="text-fg-subtle font-mono text-xs tabular-nums">
              {item.count}
            </span>
          </Link>
        ))}
      </div>
      {environments.length > 1 || environment ? (
        <div className="rounded-control bg-surface flex flex-wrap items-center gap-0.5 p-1">
          {[undefined, ...environments].map((item) => (
            <Link
              key={item ?? ""}
              to="."
              search={{
                q: query,
                tab: tab === "inbox" ? undefined : tab,
                env: item,
              }}
              className={cn(segment, environment === item && segmentActive)}
            >
              {item ?? "All"}
            </Link>
          ))}
        </div>
      ) : null}
      <form
        className="relative ml-auto w-full sm:w-64"
        onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get("q");
          void navigate({
            to: ".",
            search: {
              tab: tab === "inbox" ? undefined : tab,
              q: typeof value === "string" && value ? value : undefined,
              env: environment,
            },
          });
        }}
      >
        <Search className="text-fg-subtle pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <input
          ref={searchBox}
          name="q"
          defaultValue={query}
          placeholder="Search errors"
          aria-label="Search errors"
          className={cn(inputClasses, "h-10 pl-9")}
        />
      </form>
    </div>
  );
}
