import type { Pack } from "~/features/emojis/components/read-pack";
import { useRef, useState } from "react";
import { Button } from "@soroi/ui";
import { Images } from "lucide-react";
import { readPack } from "~/features/emojis/components/read-pack";

export function AddManyButton({
  disabled,
  onPicked,
}: {
  disabled: boolean;
  onPicked: (pack: Pack) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [opening, setOpening] = useState(false);

  async function open(files: File[]) {
    if (!files.length) return;
    setOpening(true);
    try {
      onPicked(await readPack(files));
    } finally {
      setOpening(false);
    }
  }

  return (
    <>
      <Button
        disabled={disabled}
        loading={opening}
        onClick={() => picker.current?.click()}
      >
        {opening ? null : <Images />}
        Add many
      </Button>
      <input
        ref={picker}
        type="file"
        multiple
        accept="image/png,image/gif,image/webp,.zip,application/zip"
        aria-label="Images or a zip"
        hidden
        onChange={(event) => {
          void open([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
    </>
  );
}
