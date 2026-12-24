import type { ReactNode } from "react";
import { useConnectionState, useParticipants } from "@livekit/components-react";
import { ConnectionState } from "livekit-client";
import { Users } from "lucide-react";
import { CopyLinkButton } from "~/features/meetings/components/CopyLinkButton";

const STATE_TEXT: Partial<Record<ConnectionState, string>> = {
  [ConnectionState.Connecting]: "Connecting…",
  [ConnectionState.Reconnecting]: "Connection lost. Reconnecting…",
  [ConnectionState.SignalReconnecting]: "Connection lost. Reconnecting…",
};

export function CallTopBar({
  title,
  code,
  note,
}: {
  title: string;
  code: string;
  note: ReactNode;
}) {
  const people = useParticipants();
  const state = useConnectionState();
  const problem = STATE_TEXT[state];
  return (
    <div className="flex shrink-0 items-center gap-3 px-4 pt-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{title}</span>
        <span className="text-fg-subtle text-caption font-mono">{code}</span>
      </div>
      {note}
      {problem ? (
        <span role="status" className="text-fg-muted text-caption">
          {problem}
        </span>
      ) : null}
      <span
        className="text-fg-muted text-caption flex items-center gap-1.5"
        data-testid="people-count"
        title="People in the call"
      >
        <Users className="size-4" />
        {people.length}
      </span>
      <CopyLinkButton code={code} />
    </div>
  );
}
