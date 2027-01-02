import { useRef, useState } from "react";
import { FileUp, FolderUp } from "lucide-react";
import { Button } from "../buttons/Button";
import { cn } from "../class-names";

export function ImportFilePicker({
  accept,
  hint,
  folder,
  busy,
  onPick,
}: {
  accept: string;
  hint: string;
  folder: boolean;
  busy: boolean;
  onPick: (files: File[]) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const picked = (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    // The same file can be picked again after a change.
    input.value = "";
    if (files.length > 0) onPick(files);
  };

  return (
    <div
      className={cn(
        "rounded-panel bg-raised/50 flex flex-col items-start gap-3 p-6 transition-colors",
        over && "bg-raised",
      )}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const files = [...event.dataTransfer.files];
        if (files.length > 0 && !busy) onPick(files);
      }}
    >
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          loading={busy}
          onClick={() => fileInput.current?.click()}
        >
          {busy ? null : <FileUp />}
          {busy ? "Reading" : "Choose file"}
        </Button>
        {folder ? (
          <Button disabled={busy} onClick={() => folderInput.current?.click()}>
            <FolderUp />
            Choose folder
          </Button>
        ) : null}
      </div>
      <p className="text-fg-muted text-sm">{hint}</p>
      <input
        ref={fileInput}
        type="file"
        accept={accept}
        aria-label="File to import"
        hidden
        onChange={(event) => picked(event.currentTarget)}
      />
      {folder ? (
        <input
          ref={folderInput}
          type="file"
          aria-label="Folder to import"
          hidden
          {...{ webkitdirectory: "" }}
          onChange={(event) => picked(event.currentTarget)}
        />
      ) : null}
    </div>
  );
}
