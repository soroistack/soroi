import { useEffect, useState } from "react";
import { ImageUp } from "lucide-react";
import { addUploads } from "~/features/upload/upload-store";

// Files dropped anywhere on the page upload. The overlay shows while files hover over the window.
export function DropZone() {
  const [over, setOver] = useState(false);

  // A drop on the window needs window listeners.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) =>
      event.dataTransfer?.types.includes("Files") ?? false;
    function enter(event: DragEvent) {
      if (!hasFiles(event)) return;
      depth += 1;
      setOver(true);
    }
    function leave(event: DragEvent) {
      if (!hasFiles(event)) return;
      depth = Math.max(depth - 1, 0);
      if (depth === 0) setOver(false);
    }
    function overWindow(event: DragEvent) {
      if (hasFiles(event)) event.preventDefault();
    }
    function drop(event: DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setOver(false);
      addUploads(event.dataTransfer?.files ?? []);
    }
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", overWindow);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", overWindow);
      window.removeEventListener("drop", drop);
    };
  }, []);

  if (!over) return null;
  return (
    <div className="bg-scrim pointer-events-none fixed inset-0 z-50 grid place-items-center p-6 backdrop-blur-sm">
      <div className="rounded-panel border-accent bg-surface/90 flex flex-col items-center gap-3 border-2 border-dashed px-16 py-12 text-center">
        <ImageUp className="text-accent size-10" />
        <p className="font-display text-lg font-medium">Drop to upload</p>
        <p className="text-fg-muted text-sm">
          Photos and videos keep their original files.
        </p>
      </div>
    </div>
  );
}
