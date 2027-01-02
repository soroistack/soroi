import { useEffect, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { IssueView } from "~/features/issues/components/IssueView";
import { NewIssueDialog } from "~/features/issues/components/NewIssueDialog";
import { typing } from "~/features/issues/typing";
import { useBackToBoard } from "~/features/issues/use-back-to-board";
import { useBoardData } from "~/features/issues/use-board-data";
import { useLiveBoard } from "~/features/live/use-live-board";
import { useTRPC } from "~/platform/trpc-client";

export function IssuePage({
  issueRef,
  viewerId,
  viewerEmail,
  canManage,
  baseUrl,
}: {
  issueRef: string;
  viewerId: string;
  viewerEmail: string;
  canManage: boolean;
  baseUrl: string;
}) {
  const { overview, lookup } = useBoardData();
  useLiveBoard();
  const trpc = useTRPC();
  const { data: issue } = useSuspenseQuery(
    trpc.issues.get.queryOptions({ ref: issueRef }),
  );
  const [creating, setCreating] = useState(false);
  const back = useBackToBoard();
  const navigate = useNavigate();

  // effect: C opens a new issue. Escape goes back to the board, like in Linear.
  // In a text field the first Escape only leaves the field. An open menu closes first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (typing(e.target)) {
        if (e.key === "Escape") (e.target as HTMLElement).blur();
        return;
      }
      if (document.querySelector("[role=dialog], [role=menu], [role=listbox]"))
        return;
      if (e.key === "Escape") back();
      if (e.key === "c" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setCreating(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex flex-col gap-6 px-4 sm:px-8">
      <IssueView
        issueRef={issueRef}
        overview={overview}
        lookup={lookup}
        viewerId={viewerId}
        viewerEmail={viewerEmail}
        canManage={canManage}
        baseUrl={baseUrl}
        onBack={back}
        onDeleted={() => void navigate({ to: "/", replace: true })}
      />
      <NewIssueDialog
        open={creating}
        onOpenChange={setCreating}
        overview={overview}
        defaults={{ teamId: issue.teamId }}
        viewerId={viewerId}
        onCreated={(ref) =>
          void navigate({ to: "/issue/$ref", params: { ref } })
        }
      />
    </div>
  );
}
