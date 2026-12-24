import type { ReactNode } from "react";
import type { EventKind } from "~/features/issues/activity";
import type { Lookups } from "~/features/issues/use-board-data";
import { displayName } from "~/features/accounts/accounts";
import { labelIds, listText } from "~/features/issues/activity";
import { StateIcon } from "~/features/issues/components/StateIcon";
import { priorityName } from "~/features/issues/issues";
import { Avatar } from "~/ui/Avatar";
import { useNow } from "~/ui/now-context";
import { relativeTime } from "~/ui/relative-time";

export interface ActivityEventData {
  id: string;
  actorId: string;
  // "sent": a user of an app sent it as feedback, `to` names the app.
  kind: EventKind | "created" | "sent";
  from: string | null;
  to: string | null;
  createdAt: Date;
}

export function ActivityEvent({
  event,
  lookup,
}: {
  event: ActivityEventData;
  lookup: Lookups;
}) {
  const now = useNow();
  const sent = event.kind === "sent";
  const actor = sent ? null : (lookup.member.get(event.actorId) ?? null);
  const formerName = sent ? "A user" : "Former member";
  const state =
    event.kind === "status" && event.to
      ? lookup.state.get(event.to)
      : undefined;
  return (
    <li className="text-fg-subtle flex items-center gap-3 text-xs">
      <span className="grid h-5 w-7 shrink-0 place-items-center">
        {state ? (
          <StateIcon kind={state.kind} tone={state.tone} />
        ) : (
          <Avatar user={actor} />
        )}
      </span>
      <p className="min-w-0">
        {strong(actor ? displayName(actor) : formerName)}{" "}
        {eventText(event, lookup)}
        {" · "}
        {relativeTime(event.createdAt.getTime() / 1000, now)}
      </p>
    </li>
  );
}

function eventText(event: ActivityEventData, lookup: Lookups) {
  const { from, to } = event;
  const member = (id: string | null) => {
    const found = id ? lookup.member.get(id) : undefined;
    return found ? displayName(found) : "a former member";
  };
  const stateName = (id: string | null) =>
    (id && lookup.state.get(id)?.name) ?? "a deleted status";
  const labelName = (id: string | null) =>
    (id && lookup.label.get(id)?.name) ?? "a deleted label";

  switch (event.kind) {
    case "created":
      return <>created the issue</>;
    case "sent":
      return <>sent this from {strong(to)}</>;
    case "status":
      return (
        <>
          moved from {strong(stateName(from))} to {strong(stateName(to))}
        </>
      );
    case "priority":
      if (to === "0") return <>removed priority</>;
      if (from === "0")
        return <>set priority to {strong(priorityName(Number(to)))}</>;
      return (
        <>
          changed priority from {strong(priorityName(Number(from)))} to{" "}
          {strong(priorityName(Number(to)))}
        </>
      );
    case "assignee":
      if (!to) return <>removed assignee</>;
      if (to === event.actorId && !from) return <>self-assigned the issue</>;
      if (!from) return <>assigned the issue to {strong(member(to))}</>;
      return (
        <>
          reassigned from {strong(member(from))} to {strong(member(to))}
        </>
      );
    case "title":
      return <>changed the title to {strong(to)}</>;
    case "label_added":
    case "label_removed": {
      const ids = labelIds(to);
      const verb = event.kind === "label_added" ? "added" : "removed";
      return (
        <>
          {verb} {ids.length === 1 ? "label" : "labels"}{" "}
          {strong(listText(ids.map(labelName)))}
        </>
      );
    }
  }
}

function strong(text: ReactNode) {
  return <span className="text-fg-muted font-medium">{text}</span>;
}
