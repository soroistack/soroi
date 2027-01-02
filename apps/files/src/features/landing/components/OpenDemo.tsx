import type { DemoFile } from "~/features/landing/demo-files";
import type { PickedFile } from "~/features/uploads/upload-queue";
import { useRef, useState } from "react";
import { Button, cn } from "@soroi/ui";
import { Upload } from "lucide-react";
import { FileRow } from "~/features/landing/components/FileRow";
import { openFiles } from "~/features/landing/demo-files";
import { mimeFor } from "~/features/nodes/file-types";
import { FilePreview } from "~/features/preview/components/FilePreview";
import { DropZone } from "~/features/uploads/components/DropZone";
import { pickedFiles } from "~/features/uploads/upload-queue";

// The app's own preview. A file of the visitor opens from memory and is never sent.
export function OpenDemo() {
  const [own, setOwn] = useState<DemoFile | null>(null);
  const [name, setName] = useState(openFiles[0]!.name);
  const picker = useRef<HTMLInputElement>(null);
  const files = own ? [own, ...openFiles.slice(0, -1)] : openFiles;
  const open = files.find((file) => file.name === name) ?? files[0]!;

  function take(picked: PickedFile[]) {
    const file = picked[0]?.file;
    if (!file) return;
    if (own?.src) URL.revokeObjectURL(own.src);
    setOwn({
      name: file.name,
      mime: mimeFor(file.name, file.type),
      size: file.size,
      src: URL.createObjectURL(file),
    });
    setName(file.name);
  }

  return (
    <DropZone enabled label="Drop to open it here" onFiles={take}>
      <div className="flex flex-col gap-3">
        <div className="files-preview flex flex-col">
          <FilePreview
            key={open.src}
            src={open.src ?? ""}
            name={open.name}
            mime={open.mime}
            size={open.size}
          />
        </div>
        <ul className="bg-surface rounded-panel flex flex-col p-2">
          {files.map((file) => (
            <li key={file.src}>
              <button
                type="button"
                aria-pressed={file === open}
                onClick={() => setName(file.name)}
                className={cn(
                  "rounded-control hover:bg-raised/50 w-full cursor-pointer text-left transition-colors",
                  file === open && "bg-accent/10 hover:bg-accent/10",
                )}
              >
                <FileRow file={file} />
              </button>
            </li>
          ))}
        </ul>
        <div>
          <Button
            variant="ghost"
            className="h-11"
            onClick={() => picker.current?.click()}
          >
            <Upload />
            Open a file of yours
          </Button>
          <input
            ref={picker}
            type="file"
            hidden
            onChange={(event) => {
              take(pickedFiles(event.target.files));
              event.target.value = "";
            }}
          />
        </div>
      </div>
    </DropZone>
  );
}
