import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Mic, MicOff, Video, VideoOff } from "lucide-react";
import { toast } from "sonner";
import { MediaToggle } from "~/features/room/components/MediaToggle";
import { useMediaPreview } from "~/features/room/components/use-media-preview";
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

// The page before the call: camera preview, microphone and camera on or off, and the name.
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
  const [camera, setCamera] = useState(true);
  const [microphone, setMicrophone] = useState(true);
  const [name, setName] = useState(defaultName);
  const preview = useMediaPreview(camera, microphone);
  const blocked = preview.state === "blocked";

  const join = useMutation(
    trpc.room.join.mutationOptions({
      onSuccess: (answer) =>
        onJoined({
          serverUrl: answer.serverUrl,
          token: answer.token,
          ticket: answer.ticket,
          camera: camera && !blocked,
          microphone: microphone && !blocked,
        }),
      onError: (error) => toast.error(error.message),
    }),
  );

  // A form action, not onSubmit: React runs an early press on Join when the page is ready.
  // With onSubmit the browser reloads the page and the press is lost.
  const submit = () => join.mutate({ code, name });

  return (
    <div className="mx-auto grid w-full max-w-5xl items-center gap-8 px-4 py-8 sm:px-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-4">
        <div className="rounded-panel bg-surface relative grid aspect-video place-items-center overflow-hidden">
          <video
            ref={preview.videoRef}
            autoPlay
            muted
            playsInline
            className={cn(
              "absolute inset-0 size-full -scale-x-100 object-cover",
              preview.state !== "on" && "invisible",
            )}
          />
          {preview.state === "on" ? null : (
            <p className="text-fg-muted px-6 text-center text-sm">
              {blocked
                ? "The browser blocks the camera and the microphone. Allow them in the address bar, or join without them."
                : camera
                  ? "Starting the camera…"
                  : "Your camera is off."}
            </p>
          )}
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
            onClick={() => setMicrophone((value) => !value)}
          />
          <MediaToggle
            on={camera && !blocked}
            disabled={blocked}
            label={camera ? "Turn the camera off" : "Turn the camera on"}
            onIcon={Video}
            offIcon={VideoOff}
            onClick={() => setCamera((value) => !value)}
          />
        </div>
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
