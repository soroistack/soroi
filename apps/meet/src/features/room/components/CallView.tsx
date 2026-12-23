import type { JoinedCall } from "~/features/room/components/Lobby";
import { LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react";
import { DisconnectReason } from "livekit-client";
import { toast } from "sonner";
import { CallBody } from "~/features/notes/components/CallBody";
import { CallStage } from "~/features/room/components/CallStage";
import { CallTopBar } from "~/features/room/components/CallTopBar";
import { ControlBar } from "~/features/room/components/ControlBar";

export function CallView({
  call,
  title,
  code,
  member,
  onLeft,
}: {
  call: JoinedCall;
  title: string;
  code: string;
  member: boolean;
  onLeft: (reason: "left" | "failed") => void;
}) {
  return (
    <LiveKitRoom
      serverUrl={call.serverUrl}
      token={call.token}
      connect
      audio={call.microphone}
      video={call.camera}
      options={{ adaptiveStream: true, dynacast: true }}
      onDisconnected={(reason) =>
        onLeft(
          reason === undefined || reason === DisconnectReason.CLIENT_INITIATED
            ? "left"
            : "failed",
        )
      }
      onError={(error) => {
        console.error("Meet call error", error);
        toast.error("Could not reach the media server. Try again.");
        onLeft("failed");
      }}
      onMediaDeviceFailure={() =>
        toast.error(
          "The browser blocks the camera or the microphone. Allow them in the address bar.",
        )
      }
      className="flex h-dvh flex-col"
    >
      <CallTopBar title={title} code={code} />
      {call.ticket ? (
        <CallBody ticket={call.ticket} code={code} member={member} />
      ) : (
        <>
          <CallStage board={null} />
          <ControlBar />
        </>
      )}
      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}
