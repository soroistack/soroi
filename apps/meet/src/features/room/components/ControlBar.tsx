import type { ReactNode } from "react";
import { useLocalParticipant, useRoomContext } from "@livekit/components-react";
import { toast } from "sonner";
import { ControlBarView } from "~/features/room/components/ControlBarView";

function screenError(error: unknown) {
  // The person closed the screen picker. Nothing went wrong.
  if (error instanceof Error && error.name === "NotAllowedError") return;
  toast.error("Could not share the screen.");
}

// CallView shows why the camera or the microphone failed (onMediaDeviceFailure).
const shownByCallView = () => {};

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
          .catch(shownByCallView)
      }
      onCamera={() =>
        void localParticipant
          .setCameraEnabled(!isCameraEnabled)
          .catch(shownByCallView)
      }
      onShare={() =>
        void localParticipant
          .setScreenShareEnabled(!isScreenShareEnabled, { audio: true })
          .catch(screenError)
      }
      onLeave={() => void room.disconnect()}
    />
  );
}
