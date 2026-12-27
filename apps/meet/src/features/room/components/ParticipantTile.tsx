import type { TrackReferenceOrPlaceholder } from "@livekit/components-react";
import {
  isTrackReference,
  useIsMuted,
  useIsSpeaking,
  useParticipantInfo,
  VideoTrack,
} from "@livekit/components-react";
import { cn } from "@soroi/ui";
import { Track } from "livekit-client";
import { TileView } from "~/features/room/components/TileView";
import { guestOf } from "~/features/room/participant";

export function ParticipantTile({
  trackRef,
  className,
}: {
  trackRef: TrackReferenceOrPlaceholder;
  className?: string;
}) {
  const participant = trackRef.participant;
  const { name, identity, metadata } = useParticipantInfo({ participant });
  const speaking = useIsSpeaking(participant);
  const micMuted = useIsMuted({ participant, source: Track.Source.Microphone });
  const videoMuted = useIsMuted(trackRef);
  const screen = trackRef.source === Track.Source.ScreenShare;
  return (
    <TileView
      name={name || identity || "Someone"}
      you={participant.isLocal}
      guest={guestOf(metadata)}
      micOff={micMuted}
      sharing={screen}
      speaking={speaking}
      className={className}
      video={
        isTrackReference(trackRef) && !videoMuted ? (
          <VideoTrack
            trackRef={trackRef}
            className={cn(
              "absolute inset-0 size-full",
              screen ? "object-contain" : "object-cover",
              participant.isLocal && !screen && "-scale-x-100",
            )}
          />
        ) : undefined
      }
    />
  );
}
