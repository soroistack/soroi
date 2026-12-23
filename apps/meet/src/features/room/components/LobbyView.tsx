import type { ReactNode } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { Mic, MicOff, Video, VideoOff } from "lucide-react";
import { MediaToggle } from "~/features/room/components/MediaToggle";

export function LobbyView({
  title,
  member,
  preview,
  blocked,
  camera,
  microphone,
  name,
  autoFocus,
  joining,
  onCamera,
  onMicrophone,
  onName,
  onJoin,
}: {
  title: ReactNode;
  member: boolean;
  preview: ReactNode;
  blocked?: boolean;
  camera: boolean;
  microphone: boolean;
  name: string;
  autoFocus?: boolean;
  joining?: boolean;
  onCamera: () => void;
  onMicrophone: () => void;
  onName: (name: string) => void;
  onJoin: () => void;
}) {
  return (
    <div className="mx-auto grid w-full max-w-5xl items-center gap-8 px-4 py-8 sm:px-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-4">
        <div className="rounded-panel bg-surface relative grid aspect-video place-items-center overflow-hidden">
          {preview}
        </div>
        <div className="flex justify-center gap-3">
          <MediaToggle
            on={microphone && !blocked}
            disabled={blocked}
            label={
              microphone ? "Turn the microphone off" : "Turn the microphone on"
            }
            onIcon={Mic}
            offIcon={MicOff}
            onClick={onMicrophone}
          />
          <MediaToggle
            on={camera && !blocked}
            disabled={blocked}
            label={camera ? "Turn the camera off" : "Turn the camera on"}
            onIcon={Video}
            offIcon={VideoOff}
            onClick={onCamera}
          />
        </div>
      </div>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          onJoin();
        }}
      >
        <div className="flex flex-col gap-1">
          {title}
          <p className="text-fg-muted">
            {member
              ? "Check your camera and microphone, then join."
              : "Type your name and join. You need no account."}
          </p>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Your name</span>
          <input
            value={name}
            onChange={(event) => onName(event.target.value)}
            required
            maxLength={60}
            autoFocus={autoFocus}
            autoComplete="name"
            className={cn(inputClasses, "h-11 text-base")}
          />
        </label>
        <Button
          type="submit"
          variant="primary"
          loading={joining}
          disabled={!name.trim()}
          className="h-11"
        >
          Join
        </Button>
      </form>
    </div>
  );
}
