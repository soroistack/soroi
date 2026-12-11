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
import { MicOff } from "lucide-react";
import { guestOf, initialsOf } from "~/features/room/participant";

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
  const shown = name || identity || "Someone";
  const showVideo = isTrackReference(trackRef) && !videoMuted;
  return (
    <div
      className={cn(
        "rounded-panel relative grid min-h-0 place-items-center overflow-hidden transition-colors",
        speaking && !screen ? "bg-raised" : "bg-surface",
        className,
      )}
      data-testid="participant-tile"
      data-name={shown}
    >
      {showVideo ? (
        <VideoTrack
          trackRef={trackRef}
          className={cn(
            "absolute inset-0 size-full",
            screen ? "object-contain" : "object-cover",
            participant.isLocal && !screen && "-scale-x-100",
          )}
        />
      ) : (
        <span
          aria-hidden
          className={cn(
            "font-display grid size-16 place-items-center rounded-full text-xl font-medium transition-colors",
            speaking ? "bg-accent text-accent-ink" : "bg-raised text-fg-muted",
          )}
        >
          {initialsOf(shown)}
        </span>
      )}
      <span
        className={cn(
          "text-caption rounded-chip absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 px-2 py-0.5 font-medium transition-colors",
          speaking && !screen
            ? "bg-accent text-accent-ink"
            : "bg-canvas/80 text-fg",
        )}
      >
        {micMuted && !screen ? (
          <MicOff aria-label="Microphone off" className="size-3.5 shrink-0" />
        ) : null}
        <span className="truncate">
          {screen ? `${shown} is sharing` : shown}
          {participant.isLocal ? " (you)" : ""}
        </span>
        {guestOf(metadata) && !screen ? (
          <span className="opacity-70">Guest</span>
        ) : null}
      </span>
    </div>
  );
}
