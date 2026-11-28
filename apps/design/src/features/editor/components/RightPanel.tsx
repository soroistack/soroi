import { Code2, Component, Frame, PenTool } from "lucide-react";
import { InspectPanel } from "~/features/dev-mode/components/InspectPanel";
import { AlignBar } from "~/features/editor/components/AlignBar";
import { AppearanceSection } from "~/features/editor/components/AppearanceSection";
import { AutoLayoutSection } from "~/features/editor/components/AutoLayoutSection";
import { ComponentSection } from "~/features/editor/components/ComponentSection";
import { FramePresets } from "~/features/editor/components/FramePresets";
import { GeometrySection } from "~/features/editor/components/GeometrySection";
import { IconSection } from "~/features/editor/components/IconSection";
import { ImageSection } from "~/features/editor/components/ImageSection";
import { InspectorSection } from "~/features/editor/components/InspectorSection";
import { TextSection } from "~/features/editor/components/TextSection";
import { TokensPanel } from "~/features/editor/components/TokensPanel";
import { commands } from "~/features/editor/editor-commands";
import { floatingPanel } from "~/features/editor/panel-classes";
import { useEditor, useEditorStore } from "~/features/editor/use-editor";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";

export function RightPanel() {
  const store = useEditorStore();
  const doc = useEditor((state) => state.doc);
  const selection = useEditor((state) => state.selection);
  const mode = useEditor((state) => state.mode);
  const tool = useEditor((state) => state.tool);
  const selectionBox = useEditor((state) => state.selectionBox);
  const zoom = useEditor((state) => state.viewport.zoom);
  const node =
    selection.length === 1
      ? doc.nodes.find((item) => item.id === selection[0])
      : undefined;
  const parent = node?.parentId
    ? doc.nodes.find((item) => item.id === node.parentId)
    : undefined;

  return (
    <aside className={cn(floatingPanel, "top-3 right-3 bottom-3 w-72")}>
      <div className="border-line flex items-center gap-2 border-b px-2.5 py-2">
        <div
          role="radiogroup"
          aria-label="Mode"
          className="bg-raised flex flex-1 rounded-lg p-0.5"
        >
          {(
            [
              ["design", "Design", PenTool],
              ["dev", "Dev", Code2],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              title={
                value === "dev"
                  ? "Dev mode: specs, measurements and code (Shift+D)"
                  : "Design mode (Shift+D)"
              }
              className={cn(
                "flex h-7 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors",
                mode === value
                  ? value === "dev"
                    ? "bg-fg text-canvas shadow-sm"
                    : "bg-surface text-fg shadow-sm"
                  : "text-fg-muted hover:text-fg",
              )}
              onClick={() => mode !== value && commands.toggleMode(store)}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          title="Zoom to 100% (Ctrl+0). Shift+1 fits the page."
          className="text-fg-muted hover:bg-raised text-2xs h-7 w-12 cursor-pointer rounded-lg tabular-nums"
          onClick={() =>
            store.motion.zoomAt(
              1 / store.getState().viewport.zoom,
              window.innerWidth / 2,
              window.innerHeight / 2,
            )
          }
        >
          {Math.round(zoom * 100)}%
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {mode === "dev" ? (
          <InspectPanel
            doc={doc}
            nodeId={selection[0]}
            measured={selectionBox}
          />
        ) : tool === "frame" ? (
          <FramePresets />
        ) : (
          <>
            {selection.length > 0 ? (
              <AlignBar count={selection.length} />
            ) : null}
            {selection.length === 0 ? (
              <TokensPanel tokens={doc.tokens} />
            ) : null}
            {selection.length > 1 ? (
              <InspectorSection title={`${selection.length} layers`}>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => commands.frameSelection(store)}
                  >
                    <Frame />
                    Frame selection
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => commands.makeComponent(store)}
                  >
                    <Component />
                    Create component
                  </Button>
                </div>
              </InspectorSection>
            ) : null}
            {node ? (
              <>
                <GeometrySection node={node} parent={parent} />
                {node.type === "frame" ? (
                  <AutoLayoutSection node={node} />
                ) : null}
                {node.type === "frame" || node.type === "instance" ? (
                  <ComponentSection node={node} doc={doc} />
                ) : null}
                {node.type === "text" ? (
                  <TextSection node={node} tokens={doc.tokens} />
                ) : null}
                {node.type === "icon" ? (
                  <IconSection node={node} tokens={doc.tokens} />
                ) : null}
                {node.type === "image" ? <ImageSection node={node} /> : null}
                <AppearanceSection node={node} tokens={doc.tokens} />
              </>
            ) : null}
          </>
        )}
      </div>
    </aside>
  );
}
