import type { ReactNode } from "react";
import {
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
} from "lucide-react";
import { MediaToggle } from "~/features/room/components/MediaToggle";

export function ControlBarView({
  microphone,
  camera,
  sharing,
  canShare,
  extra,
  onMicrophone,
  onCamera,
  onShare,
  onLeave,
}: {
  microphone: boolean;
  camera: boolean;
  sharing: boolean;
  canShare: boolean;
  extra?: ReactNode;
  onMicrophone: () => void;
  onCamera: () => void;
  onShare: () => void;
  onLeave: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center justify-center gap-3 px-3 pt-1 pb-4">
      <MediaToggle
        on={microphone}
        label={
          microphone ? "Turn the microphone off" : "Turn the microphone on"
        }
        onIcon={Mic}
        offIcon={MicOff}
        onClick={onMicrophone}
      />
      <MediaToggle
        on={camera}
        label={camera ? "Turn the camera off" : "Turn the camera on"}
        onIcon={Video}
        offIcon={VideoOff}
        onClick={onCamera}
      />
      {canShare ? (
        <button
          type="button"
          onClick={onShare}
          aria-label={sharing ? "Stop sharing" : "Share your screen"}
          aria-pressed={sharing}
          title={sharing ? "Stop sharing" : "Share your screen"}
          className={
            sharing
              ? "bg-accent text-accent-ink grid size-12 shrink-0 cursor-pointer place-items-center rounded-full transition-colors"
              : "bg-raised text-fg hover:bg-line-strong grid size-12 shrink-0 cursor-pointer place-items-center rounded-full transition-colors"
          }
        >
          {sharing ? (
            <MonitorOff className="size-5" />
          ) : (
            <MonitorUp className="size-5" />
          )}
        </button>
      ) : null}
      {extra}
      <button
        type="button"
        onClick={onLeave}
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
