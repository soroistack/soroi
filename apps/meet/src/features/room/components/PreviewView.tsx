import type { ReactNode } from "react";
import { VoiceRing } from "~/features/room/components/VoiceRing";
import { initialsOf } from "~/features/room/participant";

export function PreviewView({
  name,
  video,
  text,
}: {
  name: string;
  video?: ReactNode;
  text: string;
}) {
  return (
    <div className="rounded-panel bg-surface relative grid aspect-video place-items-center overflow-hidden">
      {video ?? (
        <div className="flex flex-col items-center gap-6 px-6">
          <VoiceRing>
            <span
              aria-hidden
              className="font-display bg-raised text-fg-muted grid size-16 place-items-center rounded-full text-xl font-medium sm:size-24 sm:text-3xl"
            >
              {initialsOf(name)}
            </span>
          </VoiceRing>
          <p role="status" className="text-fg-muted text-center text-sm">
            {text}
          </p>
        </div>
      )}
    </div>
  );
}
