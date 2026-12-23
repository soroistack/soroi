import type { ReactNode } from "react";
import type { DemoPerson } from "~/features/landing/demo-call";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { DemoStage } from "~/features/landing/components/DemoStage";
import { MEETING } from "~/features/landing/demo-call";
import { ControlBarView } from "~/features/room/components/ControlBarView";

// A call the visitor can use. It has no camera, no microphone and no other side.
export function DemoCall({
  you,
  others,
  startsInCall,
  startsSharing = false,
  canShare,
  camera,
  onCamera,
  lobby,
}: {
  you: DemoPerson;
  others: DemoPerson[];
  startsInCall: boolean;
  startsSharing?: boolean;
  canShare: boolean;
  camera: boolean;
  onCamera: () => void;
  // The page before the call. Without it, "Join again" goes straight back in.
  lobby?: (controls: {
    microphone: boolean;
    onMicrophone: () => void;
    onJoin: () => void;
  }) => ReactNode;
}) {
  const [stage, setStage] = useState<"lobby" | "call" | "left">(
    startsInCall ? "call" : "lobby",
  );
  const [microphone, setMicrophone] = useState(true);
  const [sharing, setSharing] = useState(startsSharing);
  const onMicrophone = () => setMicrophone(!microphone);

  if (stage === "lobby" && lobby)
    return (
      <div className="meet-demo meet-lobby">
        {lobby({ microphone, onMicrophone, onJoin: () => setStage("call") })}
      </div>
    );
  if (stage === "left")
    return (
      <div className="meet-demo items-center justify-center gap-4 px-6 text-center">
        <p className="font-display text-title font-medium tracking-tight">
          You left the meeting
        </p>
        <p className="text-fg-muted max-w-sm">
          {MEETING.title} goes on without you. Join again with the same link.
        </p>
        <Button
          variant="primary"
          onClick={() => setStage(lobby ? "lobby" : "call")}
        >
          Join again
        </Button>
      </div>
    );
  return (
    <div className="meet-demo">
      <DemoStage
        people={[
          {
            ...you,
            picture: camera ? you.picture : undefined,
            micOff: !microphone,
          },
          ...others,
        ]}
        sharer={sharing ? you : undefined}
      />
      <ControlBarView
        microphone={microphone}
        camera={camera}
        sharing={sharing}
        canShare={canShare}
        onMicrophone={onMicrophone}
        onCamera={onCamera}
        onShare={() => setSharing(!sharing)}
        onLeave={() => {
          setSharing(false);
          setStage("left");
        }}
      />
    </div>
  );
}
