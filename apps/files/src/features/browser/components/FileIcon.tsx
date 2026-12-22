import { cn } from "@soroi/ui";
import {
  File,
  FileArchive,
  FileAudio,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
} from "lucide-react";
import { isTextLike } from "~/features/nodes/file-types";

const ARCHIVES = [
  "zip",
  "gzip",
  "x-tar",
  "x-7z-compressed",
  "x-rar-compressed",
];

function iconFor(kind: "folder" | "file", mime: string) {
  if (kind === "folder") return Folder;
  if (mime.startsWith("image/")) return FileImage;
  if (mime.startsWith("video/")) return FileVideo;
  if (mime.startsWith("audio/")) return FileAudio;
  if (
    mime === "application/pdf" ||
    mime.includes("wordprocessing") ||
    mime === "text/markdown" ||
    mime === "text/plain"
  )
    return FileText;
  if (
    mime.includes("spreadsheet") ||
    mime === "text/csv" ||
    mime === "text/tab-separated-values"
  )
    return FileSpreadsheet;
  if (ARCHIVES.some((type) => mime === `application/${type}`))
    return FileArchive;
  if (isTextLike(mime)) return FileCode;
  return File;
}

export function FileIcon({
  kind,
  mime,
  className,
}: {
  kind: "folder" | "file";
  mime: string;
  className?: string;
}) {
  const Icon = iconFor(kind, mime);
  return (
    <Icon
      aria-hidden
      className={cn(
        "size-4.5 shrink-0",
        kind === "folder" ? "fill-accent/25 text-accent" : "text-fg-muted",
        className,
      )}
    />
  );
}
