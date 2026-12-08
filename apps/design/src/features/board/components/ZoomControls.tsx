import { Maximize, Minus, Plus } from "lucide-react";
import { Button } from "~/ui/Button";

export function ZoomControls({
  zoom,
  onZoomIn,
  onZoomOut,
  onReset,
  onFit,
}: {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onFit: () => void;
}) {
  return (
    <div className="bg-surface rounded-panel absolute right-3 bottom-3 flex items-center gap-0.5 p-1 shadow-sm">
      <Button
        size="icon"
        variant="ghost"
        title="Zoom out (-)"
        onClick={onZoomOut}
      >
        <Minus />
      </Button>
      <button
        type="button"
        title="Zoom to 100% (Shift 0)"
        onClick={onReset}
        className="text-fg-muted hover:bg-raised hover:text-fg rounded-control text-caption h-8 w-14 font-mono tabular-nums"
      >
        {Math.round(zoom * 100)}%
      </button>
      <Button
        size="icon"
        variant="ghost"
        title="Zoom in (+)"
        onClick={onZoomIn}
      >
        <Plus />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        title="Zoom to fit (Shift 1)"
        onClick={onFit}
      >
        <Maximize />
      </Button>
    </div>
  );
}
