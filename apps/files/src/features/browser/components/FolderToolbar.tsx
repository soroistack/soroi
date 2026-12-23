import type { PickedFile } from "~/features/uploads/upload-queue";
import { useRef } from "react";
import { Button } from "@soroi/ui";
import { FolderPlus, FolderUp, Upload } from "lucide-react";
import { pickedFiles } from "~/features/uploads/upload-queue";

export function FolderToolbar({
  onNewFolder,
  onFiles,
}: {
  onNewFolder: () => void;
  onFiles: (files: PickedFile[]) => void;
}) {
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="ghost" onClick={onNewFolder}>
        <FolderPlus />
        New folder
      </Button>
      <Button variant="secondary" onClick={() => folder.current?.click()}>
        <FolderUp />
        Upload folder
      </Button>
      <Button variant="primary" onClick={() => files.current?.click()}>
        <Upload />
        Upload files
      </Button>
      <input
        ref={files}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          onFiles(pickedFiles(event.target.files));
          event.target.value = "";
        }}
      />
      <input
        ref={(input) => {
          folder.current = input;
          // React has no prop for folder picks.
          input?.setAttribute("webkitdirectory", "");
        }}
        type="file"
        hidden
        onChange={(event) => {
          onFiles(pickedFiles(event.target.files));
          event.target.value = "";
        }}
      />
    </div>
  );
}
