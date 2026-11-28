import type { ReactNode } from "react";
import { toast } from "sonner";
import { commands } from "~/features/editor/editor-commands";
import { useEditor, useEditorStore } from "~/features/editor/use-editor";
import { Kbd } from "~/ui/Kbd";

function Item({
  label,
  keys,
  onSelect,
  disabled = false,
}: {
  label: string;
  keys?: string;
  onSelect: () => void;
  disabled?: boolean;
}) {
  const store = useEditorStore();
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      className="text-fg hover:bg-select disabled:hover:text-fg flex h-7 w-full cursor-default items-center justify-between gap-6 rounded-md px-2 text-left text-xs hover:text-white disabled:opacity-40 disabled:hover:bg-transparent"
      onClick={() => {
        store.set({ contextMenu: null });
        onSelect();
      }}
    >
      {label}
      {keys ? <Kbd className="shrink-0 whitespace-nowrap">{keys}</Kbd> : null}
    </button>
  );
}

function Separator(): ReactNode {
  return <div className="bg-line my-1 h-px" />;
}

async function copyText(text: string, what: string) {
  if (!text) return;
  await navigator.clipboard.writeText(text);
  toast.success(`Copied ${what}`);
}

export function CanvasContextMenu() {
  const store = useEditorStore();
  const menu = useEditor((state) => state.contextMenu);
  const mode = useEditor((state) => state.mode);
  const selection = useEditor((state) => state.selection);
  if (!menu) return null;
  const has = selection.length > 0;
  const design = mode === "design";

  return (
    <div
      role="menu"
      className="border-line-strong bg-surface shadow-menu animate-pop-in absolute z-50 flex w-60 flex-col rounded-xl border p-1"
      style={{ left: menu.x, top: menu.y }}
      onPointerDown={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      {design ? (
        <>
          <Item
            label="Copy"
            keys="Ctrl C"
            disabled={!has}
            onSelect={() => commands.copy(store)}
          />
          <Item
            label="Paste"
            keys="Ctrl V"
            disabled={!commands.canPaste()}
            onSelect={() => commands.paste(store)}
          />
          <Item
            label="Duplicate"
            keys="Ctrl D"
            disabled={!has}
            onSelect={() => commands.duplicate(store)}
          />
          <Item
            label="Delete"
            keys="Del"
            disabled={!has}
            onSelect={() => commands.remove(store)}
          />
          <Separator />
          <Item
            label="Frame selection"
            keys="Ctrl Alt G"
            disabled={!has}
            onSelect={() => commands.frameSelection(store)}
          />
          <Item
            label="Create component"
            keys="Ctrl Alt K"
            disabled={!has}
            onSelect={() => commands.makeComponent(store)}
          />
          <Item
            label="Auto layout"
            keys="Shift A"
            disabled={selection.length !== 1}
            onSelect={() => commands.toggleAutoLayout(store)}
          />
          <Separator />
          <Item
            label="Bring forward"
            keys="Ctrl ]"
            disabled={selection.length !== 1}
            onSelect={() => commands.reorder(store, 1)}
          />
          <Item
            label="Send backward"
            keys="Ctrl ["
            disabled={selection.length !== 1}
            onSelect={() => commands.reorder(store, -1)}
          />
          <Separator />
        </>
      ) : null}
      <Item
        label="Copy Tailwind classes"
        disabled={selection.length !== 1}
        onSelect={() => void copyText(commands.classesText(store), "classes")}
      />
      <Item
        label="Copy as React"
        disabled={selection.length !== 1}
        onSelect={() => void copyText(commands.reactText(store), "React code")}
      />
      <Item
        label={design ? "Inspect in dev mode" : "Back to design mode"}
        keys="Shift D"
        onSelect={() => commands.toggleMode(store)}
      />
    </div>
  );
}
