import type { PlatformAuditEvent } from "~/features/admin/admin-types";
import { Link } from "@tanstack/react-router";
import {
  eventLabel,
  subjectLabel,
} from "~/features/audit/components/audit-display";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import { Badge } from "~/ui/Badge";

const ACTOR_TONES = {
  user: "neutral",
  mcp: "plasma",
  assistant: "plasma",
  system: "neutral",
  operator: "flare",
} as const;

export function PlatformEventList({
  events,
  empty,
}: {
  events: readonly PlatformAuditEvent[];
  empty: string;
}) {
  if (events.length === 0)
    return <p className="text-fg-muted text-sm">{empty}</p>;
  return (
    <ul className="flex flex-col">
      {events.map((event) => (
        <li
          key={event.id}
          className="border-line flex flex-col gap-1 border-t py-2.5 first:border-t-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
            <Badge tone={ACTOR_TONES[event.actorType]}>
              {event.actorType === "system"
                ? "System"
                : (event.actorLabel ?? event.actorType)}
            </Badge>
            <span className="text-fg">{eventLabel(event.type)}</span>
            <span className="text-fg-muted truncate">
              {subjectLabel(event.subjectType)} {event.subjectLabel}
            </span>
          </div>
          <div className="text-fg-subtle flex shrink-0 items-center gap-3 font-mono text-xs">
            {event.workspaceId ? (
              <Link
                to="/admin/workspaces/$workspaceId"
                params={{ workspaceId: event.workspaceId }}
                className="hover:text-ion"
              >
                {event.workspaceName ?? "workspace"}
              </Link>
            ) : (
              <span>platform</span>
            )}
            <TimeAgo at={event.createdAt} />
          </div>
        </li>
      ))}
    </ul>
  );
}
