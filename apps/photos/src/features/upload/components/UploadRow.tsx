import type { UploadEntry } from "~/features/upload/upload-store";
import { Check, CircleAlert, Copy, LoaderCircle } from "lucide-react";

export function UploadRow({ entry }: { entry: UploadEntry }) {
  const percent = entry.size
    ? Math.round((Math.min(entry.loaded, entry.size) / entry.size) * 100)
    : 0;
  return (
    <li
      className="flex items-center gap-3 px-3.5 py-1.5 text-sm"
      title={entry.message}
    >
      <span className="min-w-0 flex-1 truncate">{entry.name}</span>
      <span className="text-fg-subtle text-caption flex shrink-0 items-center gap-1">
        {entry.status === "uploading" ? (
          <>
            <LoaderCircle className="size-3.5 animate-spin" />
            {percent}%
          </>
        ) : entry.status === "added" ? (
          <Check className="text-accent size-3.5" />
        ) : entry.status === "duplicate" ? (
          <>
            <Copy className="size-3.5" />
            Already there
          </>
        ) : entry.status === "failed" ? (
          <>
            <CircleAlert className="text-danger size-3.5" />
            <span className="text-danger max-w-40 truncate">
              {entry.message}
            </span>
          </>
        ) : (
          "Waiting"
        )}
      </span>
    </li>
  );
}
