import type { Tool } from "~/features/editor/editor-store";
import {
  Circle,
  Code2,
  Frame,
  Hand,
  ImagePlus,
  MousePointer2,
  Redo2,
  Smile,
  Square,
  Type,
  Undo2,
  X,
} from "lucide-react";
import { IconPicker } from "~/features/editor/components/IconPicker";
import { commands } from "~/features/editor/editor-commands";
import { insertImage } from "~/features/editor/insert-layers";
import { useEditor, useEditorStore } from "~/features/editor/use-editor";
import { cn } from "~/ui/class-names";

const TOOLS: { tool: Tool; label: string; key: string; Icon: typeof Frame }[] =
  [
    { tool: "move", label: "Move", key: "V", Icon: MousePointer2 },
    { tool: "frame", label: "Frame", key: "F", Icon: Frame },
    { tool: "rect", label: "Rectangle", key: "R", Icon: Square },
    { tool: "ellipse", label: "Ellipse", key: "O", Icon: Circle },
    { tool: "text", label: "Text", key: "T", Icon: Type },
    { tool: "hand", label: "Hand", key: "H", Icon: Hand },
  ];

const BUTTON =
  "grid size-9 cursor-pointer place-items-center rounded-xl transition-colors disabled:cursor-default disabled:opacity-35";

// The floating tool bar at the bottom of the canvas, like Figma UI3.
export function ToolDock() {
  const store = useEditorStore();
  const tool = useEditor((state) => state.tool);
  const mode = useEditor((state) => state.mode);
  const canUndo = useEditor((state) => state.canUndo);
  const canRedo = useEditor((state) => state.canRedo);
  const picking = useEditor((state) => state.iconPicker);
  const setPicking = (open: boolean) => store.set({ iconPicker: open });

  if (mode === "dev") {
    return (
      <div className="bg-fg text-canvas shadow-panel absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-2xl py-1.5 pr-1.5 pl-4">
        <Code2 className="size-4" />
        <span className="text-sm font-medium">Dev mode</span>
        <span className="text-canvas/60 text-xs">
          Click to inspect, hover to measure
        </span>
        <button
          type="button"
          title="Back to design (Shift+D)"
          className="hover:bg-canvas/15 grid size-8 cursor-pointer place-items-center rounded-xl"
          onClick={() => commands.toggleMode(store)}
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="border-line bg-surface/95 shadow-panel absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-2xl border p-1 backdrop-blur-xl">
      {TOOLS.map(({ tool: id, label, key, Icon }) => (
        <button
          key={id}
          type="button"
          title={`${label} (${key})`}
          aria-label={label}
          aria-pressed={tool === id}
          className={cn(
            BUTTON,
            tool === id
              ? "bg-select text-white"
              : "text-fg-muted hover:bg-raised hover:text-fg",
          )}
          onClick={() => store.set({ tool: id })}
        >
          <Icon className="size-4.5" />
        </button>
      ))}
      <button
        type="button"
        title="Icon (Shift+I)"
        aria-label="Icon"
        aria-pressed={picking}
        className={cn(
          BUTTON,
          picking
            ? "bg-raised text-fg"
            : "text-fg-muted hover:bg-raised hover:text-fg",
        )}
        onClick={() => setPicking(!picking)}
      >
        <Smile className="size-4.5" />
      </button>
      <label
        title="Image (Shift+Ctrl+K)"
        aria-label="Image"
        className={cn(BUTTON, "text-fg-muted hover:bg-raised hover:text-fg")}
      >
        <ImagePlus className="size-4.5" />
        <input
          data-image-input=""
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          className="sr-only"
          onChange={(event) => {
            for (const file of event.currentTarget.files ?? [])
              void insertImage(store, file);
            event.currentTarget.value = "";
          }}
        />
      </label>
      {picking ? <IconPicker onDone={() => setPicking(false)} /> : null}
      <span className="bg-line mx-1 h-6 w-px" />
      <button
        type="button"
        title="Undo (Ctrl+Z)"
        aria-label="Undo"
        disabled={!canUndo}
        className={cn(BUTTON, "text-fg-muted hover:bg-raised")}
        onClick={() => store.undo()}
      >
        <Undo2 className="size-4.5" />
      </button>
      <button
        type="button"
        title="Redo (Ctrl+Shift+Z)"
        aria-label="Redo"
        disabled={!canRedo}
        className={cn(BUTTON, "text-fg-muted hover:bg-raised")}
        onClick={() => store.redo()}
      >
        <Redo2 className="size-4.5" />
      </button>
      <span className="bg-line mx-1 h-6 w-px" />
      <button
        type="button"
        title="Dev mode: specs, measurements and code (Shift+D)"
        className="text-fg-muted hover:bg-raised hover:text-fg flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-medium"
        onClick={() => commands.toggleMode(store)}
      >
        <Code2 className="size-4" />
        Dev
      </button>
    </div>
  );
}
