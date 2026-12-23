import type { ReactNode } from "react";
import { useLocalParticipant, useRoomContext } from "@livekit/components-react";
import {
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
} from "lucide-react";
import { toast } from "sonner";
import { MediaToggle } from "~/features/room/components/MediaToggle";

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
    <div className="flex shrink-0 items-center justify-center gap-3 px-3 pt-1 pb-4">
      <MediaToggle
        on={isMicrophoneEnabled}
        label={
          isMicrophoneEnabled
            ? "Turn the microphone off"
            : "Turn the microphone on"
        }
        onIcon={Mic}
        offIcon={MicOff}
        onClick={() =>
          void localParticipant
            .setMicrophoneEnabled(!isMicrophoneEnabled)
            .catch((error: unknown) => mediaError(error, "microphone"))
        }
      />
      <MediaToggle
        on={isCameraEnabled}
        label={isCameraEnabled ? "Turn the camera off" : "Turn the camera on"}
        onIcon={Video}
        offIcon={VideoOff}
        onClick={() =>
          void localParticipant
            .setCameraEnabled(!isCameraEnabled)
            .catch((error: unknown) => mediaError(error, "camera"))
        }
      />
      {canShare ? (
        <button
          type="button"
          onClick={() =>
            void localParticipant
              .setScreenShareEnabled(!isScreenShareEnabled, { audio: true })
              .catch((error: unknown) => mediaError(error, "screen"))
          }
          aria-label={
            isScreenShareEnabled ? "Stop sharing" : "Share your screen"
          }
          aria-pressed={isScreenShareEnabled}
          title={isScreenShareEnabled ? "Stop sharing" : "Share your screen"}
          className={
            isScreenShareEnabled
              ? "bg-accent text-accent-ink grid size-12 cursor-pointer place-items-center rounded-full transition-colors"
              : "bg-raised text-fg hover:bg-line-strong grid size-12 cursor-pointer place-items-center rounded-full transition-colors"
          }
        >
          {isScreenShareEnabled ? (
            <MonitorOff className="size-5" />
          ) : (
            <MonitorUp className="size-5" />
          )}
        </button>
      ) : null}
      {extra}
      <button
        type="button"
        onClick={() => void room.disconnect()}
        aria-label="Leave the meeting"
        title="Leave"
        className="bg-danger text-canvas hover:bg-danger/85 ml-3 flex h-12 cursor-pointer items-center gap-2 rounded-full px-5 font-medium transition-colors"
      >
        <PhoneOff className="size-5" />
        Leave
      </button>
    </div>
  );
}
