import { Suspense, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { IssuePreview } from "~/features/issues/components/IssuePreview";
import { IssueView } from "~/features/issues/components/IssueView";
import { typing } from "~/features/issues/typing";
import { useBackToBoard } from "~/features/issues/use-back-to-board";
import { useBoardData } from "~/features/issues/use-board-data";
import { useLiveBoard } from "~/features/live/use-live-board";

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
  const { overview, cards, lookup } = useBoardData();
  useLiveBoard();
  const back = useBackToBoard();
  const navigate = useNavigate();

  // effect: Escape goes back to the board, like in Linear. In a text field the
  // first Escape only leaves the field. An open menu closes first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (typing(e.target)) {
        (e.target as HTMLElement).blur();
        return;
      }
      if (document.querySelector("[role=dialog], [role=menu], [role=listbox]"))
        return;
      back();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex flex-col gap-6 px-4 sm:px-8">
      <Suspense
        fallback={
          <IssuePreview
            issueRef={issueRef}
            card={cards.find((c) => c.identifier === issueRef)}
            lookup={lookup}
            onBack={back}
          />
        }
      >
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
      </Suspense>
    </div>
  );
}
