import { useState } from "react";
import { cn } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { LobbyView } from "~/features/room/components/LobbyView";
import { useMediaPreview } from "~/features/room/components/use-media-preview";
import { useTRPC } from "~/platform/trpc-client";

export type JoinedCall = {
  serverUrl: string;
  token: string;
  // Shows who this browser is in this call. See features/summary/server/ticket.ts.
  ticket: string;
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

  return (
    <LobbyView
      title={
        <h1 className="font-display text-title font-medium tracking-tight">
          {title}
        </h1>
      }
      member={member}
      preview={
        <>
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
        </>
      }
      blocked={blocked}
      camera={camera}
      microphone={microphone}
      name={name}
      autoFocus={!defaultName}
      joining={join.isPending}
      onCamera={() => setCamera((value) => !value)}
      onMicrophone={() => setMicrophone((value) => !value)}
      onName={setName}
      onJoin={() => join.mutate({ code, name })}
    />
  );
}
