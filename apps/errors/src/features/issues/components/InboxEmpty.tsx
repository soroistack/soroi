import type { IssueTab } from "~/features/issues/issue-tabs";
import { Link } from "@tanstack/react-router";
import { CircleCheck, EyeOff, SearchX, Undo2 } from "lucide-react";
import { buttonVariants } from "~/ui/button-variants";
import { EmptyState } from "~/ui/EmptyState";

const TEXT = {
  inbox: {
    icon: CircleCheck,
    title: "Inbox zero",
    body: "No open errors. New and regressed issues land here.",
  },
  resolved: {
    icon: Undo2,
    title: "Nothing resolved yet",
    body: "Resolve an issue when its fix is out. It comes back here as regressed if it happens again.",
  },
  ignored: {
    icon: EyeOff,
    title: "Nothing ignored",
    body: "Ignored issues stay quiet, even when new events arrive.",
  },
} satisfies Record<IssueTab, unknown>;

export function InboxEmpty({
  tab,
  query,
  environment,
  resolved,
}: {
  tab: IssueTab;
  query?: string;
  environment?: string;
  resolved: number;
}) {
  if (query) {
    return (
      <EmptyState
        icon={SearchX}
        title="No matches"
        actions={
          <Link
            to="."
            search={{
              tab: tab === "inbox" ? undefined : tab,
              env: environment,
            }}
            className={buttonVariants({ size: "sm" })}
          >
            Clear the search
          </Link>
        }
      >
        No {tab === "inbox" ? "open" : tab} issue mentions “{query}”.
      </EmptyState>
    );
  }
  const text = TEXT[tab];
  return (
    <EmptyState
      icon={text.icon}
      title={text.title}
      actions={
        tab === "inbox" && resolved > 0 ? (
          <Link
            to="."
            search={{ tab: "resolved", env: environment }}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            See {resolved} resolved
          </Link>
        ) : null
      }
    >
      {text.body}
    </EmptyState>
  );
}
