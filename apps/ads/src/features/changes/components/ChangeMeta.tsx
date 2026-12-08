import type { ChangeData } from "~/platform/router-types";
import { cn } from "@soroi/ui";
import { formatRelative } from "~/features/clock/relative";

const statusText = {
  proposed: "Waiting",
  applied: "Done",
  rejected: "Rejected",
  failed: "Failed",
};

// Who asked for a change, when, and what happened to it.
export function ChangeMeta({
  change,
  showStatus = true,
}: {
  change: ChangeData;
  showStatus?: boolean;
}) {
  const who =
    change.agentName && showStatus
      ? `${change.agentName} for ${change.createdByName}`
      : (change.agentName ?? change.createdByName);
  const decided =
    change.agentName && change.decidedByName && change.status !== "proposed"
      ? `${change.status === "rejected" ? "rejected" : "approved"} by ${change.decidedByName}`
      : null;
  return (
    <p className="text-fg-subtle text-caption flex flex-wrap gap-x-1.5">
      {showStatus ? (
        <span
          className={cn(
            "font-medium",
            change.status === "applied" && "text-good",
            change.status === "proposed" && "text-warn",
            change.status === "failed" && "text-danger",
          )}
        >
          {statusText[change.status]}
        </span>
      ) : null}
      {showStatus ? <span aria-hidden>·</span> : null}
      <span>{who}</span>
      {decided ? (
        <>
          <span aria-hidden>·</span>
          <span>{decided}</span>
        </>
      ) : null}
      <span aria-hidden>·</span>
      <time dateTime={change.createdAt.toISOString()}>
        {formatRelative(change.createdAt)}
      </time>
    </p>
  );
}
