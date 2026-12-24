import { useCallback } from "react";
import { PreviewView } from "~/features/room/components/PreviewView";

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
    <PreviewView
      name={name}
      text={text}
      video={
        stream ? (
          <video
            ref={show}
            autoPlay
            muted
            playsInline
            className="absolute inset-0 size-full -scale-x-100 object-cover"
          />
        ) : undefined
      }
    />
  );
}
