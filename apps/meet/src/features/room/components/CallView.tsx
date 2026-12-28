import type { JoinedCall } from "~/features/room/components/Lobby";
import { LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react";
import { DisconnectReason } from "livekit-client";
import { toast } from "sonner";
import { CallStage } from "~/features/room/components/CallStage";
import { CallTopBar } from "~/features/room/components/CallTopBar";
import { ControlBar } from "~/features/room/components/ControlBar";
import { deviceProblem } from "~/features/room/device-problem";
import { CallBody } from "~/features/summary/components/CallBody";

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
      onMediaDeviceFailure={(failure, kind) => {
        // No kind: the person closed the screen picker.
        if (kind)
          toast.error(
            deviceProblem(
              kind === "videoinput" ? "camera" : "microphone",
              failure,
            ),
          );
      }}
      className="flex h-dvh flex-col"
    >
      {call.ticket ? (
        <CallBody
          ticket={call.ticket}
          title={title}
          code={code}
          member={member}
        />
      ) : (
        <>
          <CallTopBar title={title} code={code} note={null} />
          <CallStage aiTile={null} aiView={null} />
          <ControlBar />
        </>
      )}
      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}
