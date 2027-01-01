import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { CameraPreview } from "~/features/room/components/CameraPreview";
import { LobbyView } from "~/features/room/components/LobbyView";
import { useDevice } from "~/features/room/components/use-device";
import { useVoiceLevel } from "~/features/room/components/use-voice-level";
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
    <LobbyView
      check={check}
      title={
        <h1 className="font-display text-title font-medium tracking-tight">
          {title}
        </h1>
      }
      member={member}
      preview={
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
      }
      camera={camera.on}
      microphone={microphone.on}
      microphoneText={microphone.problem ?? microphoneText}
      name={name}
      autoFocus={!defaultName}
      joining={join.isPending}
      onCamera={camera.toggle}
      onMicrophone={microphone.toggle}
      onName={setName}
      onJoin={submit}
    />
  );
}
