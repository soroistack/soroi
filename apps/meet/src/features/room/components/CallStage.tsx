import type { ReactNode } from "react";
import { useTracks } from "@livekit/components-react";
import { cn } from "@soroi/ui";
import { Track } from "livekit-client";
import { ParticipantTile } from "~/features/room/components/ParticipantTile";
import { gridColumns } from "~/features/room/participant";

// Everyone's camera in a grid, and the AI's tile. A shared screen or the opened AI takes the main
// area, and the tiles move to a strip.
export function CallStage({
  aiTile,
  aiView,
}: {
  aiTile: ((className?: string) => ReactNode) | null;
  aiView: ReactNode;
}) {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  const screens = tracks.filter(
    (track) => track.source === Track.Source.ScreenShare,
  );
  const cameras = tracks.filter(
    (track) => track.source === Track.Source.Camera,
  );
  const key = (track: (typeof tracks)[number]) =>
    `${track.participant.identity}-${track.source}`;

  if (screens.length > 0 || aiView) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 p-3 lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
          {aiView}
          {screens.map((track) => (
            <ParticipantTile
              key={key(track)}
              trackRef={track}
              className="flex-1"
            />
          ))}
        </div>
        <div className="flex shrink-0 gap-3 overflow-auto lg:w-64 lg:flex-col">
          {cameras.map((track) => (
            <ParticipantTile
              key={key(track)}
              trackRef={track}
              className="aspect-video w-48 shrink-0 lg:w-full"
            />
          ))}
          {aiTile?.("aspect-video w-48 shrink-0 lg:w-full")}
        </div>
      </div>
    );
  }
  return (
    <div
      className={cn(
        "grid min-h-0 flex-1 auto-rows-fr gap-3 overflow-auto p-3",
        gridColumns(cameras.length + (aiTile ? 1 : 0)),
      )}
    >
      {cameras.map((track) => (
        <ParticipantTile key={key(track)} trackRef={track} />
      ))}
      {aiTile?.()}
    </div>
  );
}
