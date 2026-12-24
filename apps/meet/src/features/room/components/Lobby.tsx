import { useRef, useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Mic, MicOff, Video, VideoOff } from "lucide-react";
import { toast } from "sonner";
import { CameraPreview } from "~/features/room/components/CameraPreview";
import { MediaToggle } from "~/features/room/components/MediaToggle";
import { useDevice } from "~/features/room/components/use-device";
import { useVoiceLevel } from "~/features/room/components/use-voice-level";
import { VoiceRing } from "~/features/room/components/VoiceRing";
import { useTRPC } from "~/platform/trpc-client";

export type JoinedCall = {
  serverUrl: string;
  token: string;
  // Shows who this browser is in this call. See features/summary/server/ticket.ts.
  // A call from Soroi Chat has none, because it has no AI summary.
  ticket: string | null;
  camera: boolean;
  microphone: boolean;
};

// The page before the call: the browser asks for the camera and the microphone, the person sees and
// hears that both work, and types the name.
export function Lobby({
  code,
  title,
  defaultName,
  member,
  onJoined,
}: {
  code: string;
  title: string;
  defaultName: string;
  member: boolean;
  onJoined: (call: JoinedCall) => void;
}) {
  const trpc = useTRPC();
  const [name, setName] = useState(defaultName);
  const camera = useDevice("camera");
  const microphone = useDevice("microphone");
  const check = useRef<HTMLDivElement>(null);
  const heard = useVoiceLevel(microphone.stream, check);

  const join = useMutation(
    trpc.room.join.mutationOptions({
      onSuccess: (answer) =>
        onJoined({
          serverUrl: answer.serverUrl,
          token: answer.token,
          ticket: answer.ticket,
          camera: camera.on,
          microphone: microphone.on,
        }),
      onError: (error) => toast.error(error.message),
    }),
  );

  // A form action, not onSubmit: React runs an early press on Join when the page is ready.
  // With onSubmit the browser reloads the page and the press is lost.
  const submit = () => join.mutate({ code, name });

  let microphoneText = "Your microphone is off.";
  if (microphone.on)
    microphoneText = "Starting the microphone. Allow it if the browser asks.";
  if (microphone.stream)
    microphoneText = heard
      ? "Your microphone works."
      : "Say something to test your microphone.";

  return (
    <div className="mx-auto grid w-full max-w-5xl items-center gap-8 px-4 py-8 sm:px-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div ref={check} className="flex flex-col gap-4">
        <CameraPreview
          name={name}
          stream={camera.stream}
          text={
            camera.problem ??
            (camera.on
              ? "Starting the camera. Allow it if the browser asks."
              : "Your camera is off.")
          }
        />
        <div className="flex justify-center gap-6">
          <VoiceRing>
            <MediaToggle
              on={microphone.on}
              label={
                microphone.on
                  ? "Turn the microphone off"
                  : "Turn the microphone on"
              }
              onIcon={Mic}
              offIcon={MicOff}
              onClick={microphone.toggle}
            />
          </VoiceRing>
          <MediaToggle
            on={camera.on}
            label={camera.on ? "Turn the camera off" : "Turn the camera on"}
            onIcon={Video}
            offIcon={VideoOff}
            onClick={camera.toggle}
          />
        </div>
        <p role="status" className="text-fg-muted text-center text-sm">
          {microphone.problem ?? microphoneText}
        </p>
      </div>
      <form className="flex flex-col gap-4" action={submit}>
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-title font-medium tracking-tight">
            {title}
          </h1>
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
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={60}
            autoFocus={!defaultName}
            autoComplete="name"
            className={cn(inputClasses, "h-11 text-base")}
          />
        </label>
        <Button
          type="submit"
          variant="primary"
          loading={join.isPending}
          disabled={!name.trim()}
          className="h-11"
        >
          Join
        </Button>
      </form>
    </div>
  );
}
