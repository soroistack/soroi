import type { ReactNode } from "react";
import { useLocalParticipant, useRoomContext } from "@livekit/components-react";
import { toast } from "sonner";
import { ControlBarView } from "~/features/room/components/ControlBarView";

function mediaError(error: unknown, what: string) {
  // The person closed the screen picker. Nothing went wrong.
  if (
    error instanceof Error &&
    error.name === "NotAllowedError" &&
    what === "screen"
  )
    return;
  toast.error(
    what === "screen"
      ? "Could not share the screen."
      : `Could not turn the ${what} on. Check that the browser may use it.`,
  );
}

export function ControlBar({ extra }: { extra?: ReactNode }) {
  const room = useRoomContext();
  const {
    localParticipant,
    isMicrophoneEnabled,
    isCameraEnabled,
    isScreenShareEnabled,
  } = useLocalParticipant();
  // Screen capture does not exist on most phones.
  const canShare =
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getDisplayMedia === "function";
  return (
    <ControlBarView
      microphone={isMicrophoneEnabled}
      camera={isCameraEnabled}
      sharing={isScreenShareEnabled}
      canShare={canShare}
      extra={extra}
      onMicrophone={() =>
        void localParticipant
          .setMicrophoneEnabled(!isMicrophoneEnabled)
          .catch((error: unknown) => mediaError(error, "microphone"))
      }
      onCamera={() =>
        void localParticipant
          .setCameraEnabled(!isCameraEnabled)
          .catch((error: unknown) => mediaError(error, "camera"))
      }
      onShare={() =>
        void localParticipant
          .setScreenShareEnabled(!isScreenShareEnabled, { audio: true })
          .catch((error: unknown) => mediaError(error, "screen"))
      }
      onLeave={() => void room.disconnect()}
    />
  );
}
