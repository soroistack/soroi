import { useEffect, useRef, useState } from "react";
import { Button } from "@soroi/ui";
import { decodeQrPixels } from "~/features/otp/qr-decode";

const SCAN_EVERY_MS = 250;

// Reads QR codes from the camera, inline in a form. `onCode` returns true when it needs no
// more codes. Each code is passed on once, so a code held in front of the camera is read once.
export function QrScanner({
  hint,
  onCode,
  onClose,
}: {
  hint: string;
  onCode: (text: string) => boolean;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const handlers = useRef({ onCode, onClose });
  handlers.current = { onCode, onClose };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    const seen = new Set<string>();
    const canvas = document.createElement("canvas");
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then(async (media) => {
        if (stopped) {
          for (const track of media.getTracks()) track.stop();
          return;
        }
        stream = media;
        const element = video.current!;
        element.srcObject = media;
        await element.play();
        timer = setInterval(() => {
          if (!element.videoWidth) return;
          canvas.width = element.videoWidth;
          canvas.height = element.videoHeight;
          const context = canvas.getContext("2d", {
            willReadFrequently: true,
          })!;
          context.drawImage(element, 0, 0);
          const text = decodeQrPixels(
            context.getImageData(0, 0, canvas.width, canvas.height),
          );
          if (!text || seen.has(text)) return;
          seen.add(text);
          if (handlers.current.onCode(text)) handlers.current.onClose();
        }, SCAN_EVERY_MS);
      })
      .catch(() =>
        setError(
          "The camera did not start. Allow the camera for this site, or use a QR code image.",
        ),
      );
    return () => {
      stopped = true;
      clearInterval(timer);
      for (const track of stream?.getTracks() ?? []) track.stop();
    };
  }, []);

  return (
    <div className="flex flex-col gap-2">
      {error ? (
        <p className="text-danger text-sm">{error}</p>
      ) : (
        <video
          ref={video}
          muted
          playsInline
          className="rounded-control bg-raised aspect-video w-full object-cover"
        />
      )}
      <div className="flex items-center justify-between gap-3">
        <p className="text-fg-muted text-sm">{hint}</p>
        <Button variant="secondary" onClick={onClose}>
          Stop camera
        </Button>
      </div>
    </div>
  );
}
