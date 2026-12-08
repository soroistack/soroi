import { useRef } from "react";
import { Camera, ImageUp } from "lucide-react";
import { decodeQrImage } from "~/features/otp/qr-decode";

const LINK =
  "text-fg-muted hover:text-fg flex cursor-pointer items-center gap-1 text-sm font-normal";

// "Scan" opens the camera; "QR image" reads a screenshot or a saved QR code.
export function QrButtons({
  onCamera,
  onImageText,
  onError,
}: {
  onCamera: () => void;
  onImageText: (text: string) => void;
  onError: (message: string) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const hasCamera =
    typeof navigator !== "undefined" && Boolean(navigator.mediaDevices);
  return (
    <div className="flex items-center gap-3">
      {hasCamera ? (
        <button type="button" onClick={onCamera} className={LINK}>
          <Camera className="size-3.5" />
          Scan
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => file.current?.click()}
        className={LINK}
      >
        <ImageUp className="size-3.5" />
        QR image
      </button>
      <input
        ref={file}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={async (event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          for (const image of files) {
            const text = await decodeQrImage(image).catch(() => null);
            if (text) onImageText(text);
            else onError(`No QR code found in ${image.name}.`);
          }
        }}
      />
    </div>
  );
}
