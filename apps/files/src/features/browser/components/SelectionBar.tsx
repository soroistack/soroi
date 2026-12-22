import { useEffect } from "react";
import { Button } from "@soroi/ui";
import { Download, X } from "lucide-react";

export function SelectionBar({
  count,
  total,
  onSelectAll,
  onDownload,
  onClear,
}: {
  count: number;
  total: number;
  onSelectAll: () => void;
  onDownload: () => void;
  onClear: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClear();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClear]);

  return (
    <div
      role="toolbar"
      aria-label="Selected items"
      className="bg-surface shadow-menu rounded-panel fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 py-2 pr-2 pl-4"
    >
      <span className="text-sm font-medium tabular-nums">{count} selected</span>
      {count < total ? (
        <Button variant="ghost" size="sm" onClick={onSelectAll}>
          Select all
        </Button>
      ) : null}
      <Button variant="primary" size="sm" onClick={onDownload}>
        <Download />
        Download
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Clear selection"
        onClick={onClear}
      >
        <X />
      </Button>
    </div>
  );
}
