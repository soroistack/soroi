import type { ReactNode, RefObject } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { Mic, MicOff, Video, VideoOff } from "lucide-react";
import { MediaToggle } from "~/features/room/components/MediaToggle";
import { VoiceRing } from "~/features/room/components/VoiceRing";

export function LobbyView({
  check,
  title,
  member,
  preview,
  camera,
  microphone,
  microphoneText,
  name,
  autoFocus,
  joining,
  onCamera,
  onMicrophone,
  onName,
  onJoin,
}: {
  check?: RefObject<HTMLDivElement | null>;
  title: ReactNode;
  member: boolean;
  preview: ReactNode;
  camera: boolean;
  microphone: boolean;
  microphoneText: string;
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
      <div ref={check} className="flex flex-col gap-4">
        {preview}
        <div className="flex justify-center gap-6">
          <VoiceRing>
            <MediaToggle
              on={microphone}
              label={
                microphone
                  ? "Turn the microphone off"
                  : "Turn the microphone on"
              }
              onIcon={Mic}
              offIcon={MicOff}
              onClick={onMicrophone}
            />
          </VoiceRing>
          <MediaToggle
            on={camera}
            label={camera ? "Turn the camera off" : "Turn the camera on"}
            onIcon={Video}
            offIcon={VideoOff}
            onClick={onCamera}
          />
        </div>
        <p role="status" className="text-fg-muted text-center text-sm">
          {microphoneText}
        </p>
      </div>
      <form className="flex flex-col gap-4" action={onJoin}>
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
