import type { ReactNode } from "react";
import type { PickedFile } from "~/features/uploads/upload-queue";
import { useRef, useState } from "react";
import { cn } from "@soroi/ui";
import { Upload } from "lucide-react";
import { droppedFiles } from "~/features/uploads/upload-queue";

// Files and folders dropped anywhere on the page upload into the open folder.
export function DropZone({
  enabled,
  label,
  onFiles,
  children,
}: {
  enabled: boolean;
  label: string;
  onFiles: (files: PickedFile[]) => void;
  children: ReactNode;
}) {
  const [active, setActive] = useState(false);
  // dragenter and dragleave fire for every child, so a counter tells when the drag left the zone.
  const depth = useRef(0);
  const isFiles = (event: React.DragEvent) =>
    enabled && event.dataTransfer.types.includes("Files");
  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onDragEnter={(event) => {
        if (!isFiles(event)) return;
        depth.current += 1;
        setActive(true);
      }}
      onDragLeave={(event) => {
        if (!isFiles(event)) return;
        depth.current -= 1;
        if (depth.current <= 0) setActive(false);
      }}
      onDragOver={(event) => {
        if (isFiles(event)) event.preventDefault();
      }}
      onDrop={(event) => {
        if (!isFiles(event)) return;
        event.preventDefault();
        depth.current = 0;
        setActive(false);
        void droppedFiles(event.dataTransfer).then(onFiles);
      }}
    >
      {children}
      <div
        aria-hidden
        className={cn(
          "bg-accent/10 rounded-panel pointer-events-none absolute inset-2 grid place-items-center opacity-0 transition-opacity",
          active && "opacity-100",
        )}
      >
        <span className="bg-surface shadow-menu rounded-control text-accent flex items-center gap-2 px-4 py-2 text-sm font-medium">
          <Upload className="size-4" />
          {label}
        </span>
      </div>
    </div>
  );
}
