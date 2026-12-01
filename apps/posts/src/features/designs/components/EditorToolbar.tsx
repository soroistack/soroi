import type { NewNodeKind } from "~/features/designs/editor-ops";
import { Button } from "@soroi/ui";
import { Circle, Redo2, Square, Type, Undo2 } from "lucide-react";

export function EditorToolbar({
  canUndo,
  canRedo,
  onAdd,
  onUndo,
  onRedo,
}: {
  canUndo: boolean;
  canRedo: boolean;
  onAdd: (kind: NewNodeKind) => void;
  onUndo: () => void;
  onRedo: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button size="sm" variant="secondary" onClick={() => onAdd("text")}>
        <Type />
        Text
      </Button>
      <Button size="sm" variant="secondary" onClick={() => onAdd("rect")}>
        <Square />
        Box
      </Button>
      <Button size="sm" variant="secondary" onClick={() => onAdd("ellipse")}>
        <Circle />
        Circle
      </Button>
      <span className="bg-line mx-1 h-5 w-px" aria-hidden />
      <Button
        size="icon"
        variant="ghost"
        aria-label="Undo"
        title="Undo (Ctrl+Z)"
        disabled={!canUndo}
        onClick={onUndo}
      >
        <Undo2 className="size-4" />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        aria-label="Redo"
        title="Redo (Ctrl+Shift+Z)"
        disabled={!canRedo}
        onClick={onRedo}
      >
        <Redo2 className="size-4" />
      </Button>
    </div>
  );
}
