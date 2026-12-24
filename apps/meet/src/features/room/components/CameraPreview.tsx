import { useCallback } from "react";
import { VoiceRing } from "~/features/room/components/VoiceRing";
import { initialsOf } from "~/features/room/participant";

// What the others will see: the camera, or the person's circle that moves with their voice.
export function CameraPreview({
  name,
  stream,
  text,
}: {
  name: string;
  stream: MediaStream | null;
  text: string;
}) {
  const show = useCallback(
    (video: HTMLVideoElement | null) => {
      if (video) video.srcObject = stream;
    },
    [stream],
  );
  return (
    <div className="rounded-panel bg-surface relative grid aspect-video place-items-center overflow-hidden">
      {stream ? (
        <video
          ref={show}
          autoPlay
          muted
          playsInline
          className="absolute inset-0 size-full -scale-x-100 object-cover"
        />
      ) : (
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
