import type { ReactNode } from "react";
import type { DemoFile } from "~/features/landing/demo-files";
import { FileIcon } from "~/features/browser/components/FileIcon";
import { formatBytes } from "~/features/nodes/file-types";

// A row of the app's file list without its links and menus.
export function FileRow({
  file,
  state = "done",
  end,
}: {
  file: Pick<DemoFile, "name" | "mime" | "size">;
  state?: "hidden" | "waiting" | "done";
  end?: ReactNode;
}) {
  return (
    <span data-state={state} className="files-row flex items-center gap-3 px-3">
      <FileIcon kind="file" mime={file.mime} />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">
        {file.name}
      </span>
      {end}
      <span className="text-fg-muted text-caption relative w-16 shrink-0 text-right tabular-nums">
        <span className="files-size">{formatBytes(file.size)}</span>
        <span className="files-progress" />
      </span>
    </span>
  );
}
