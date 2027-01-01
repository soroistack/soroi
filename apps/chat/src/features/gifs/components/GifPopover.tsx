import type { Gif } from "~/features/gifs/server/klipy";
import { ImagePlay } from "lucide-react";
import { GifPicker } from "~/features/gifs/components/GifPicker";
import { PickerPopover } from "~/features/shell/components/PickerPopover";

export function GifPopover({
  onPick,
  onClose,
  className,
}: {
  onPick: (gif: Gif) => void;
  onClose: () => void;
  className: string;
}) {
  return (
    <PickerPopover
      label="Send a GIF"
      onClose={onClose}
      className={className}
      picker={(close) => (
        <GifPicker
          onClose={close}
          onPick={(gif) => {
            close();
            onPick(gif);
          }}
        />
      )}
    >
      <ImagePlay className="size-4" />
    </PickerPopover>
  );
}
