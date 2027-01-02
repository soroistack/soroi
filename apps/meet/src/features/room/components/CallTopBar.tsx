import type { ReactNode } from "react";
import { useConnectionState, useParticipants } from "@livekit/components-react";
import { ConnectionState } from "livekit-client";
import { TopBarView } from "~/features/room/components/TopBarView";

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
  return (
    <TopBarView
      title={title}
      code={code}
      people={people.length}
      note={note}
      problem={STATE_TEXT[state]}
    />
  );
}
