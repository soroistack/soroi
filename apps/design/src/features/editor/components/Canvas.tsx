import type { CSSProperties } from "react";
import type { DesignNode } from "~/features/design/design";
import {
  Fragment,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { NodeView } from "~/features/design/components/NodeView";
import { buildDocIndex, pageRoots } from "~/features/design/doc-index";
import { fontFamiliesOf, googleFontsHrefs } from "~/features/design/node-style";
import { clientToWorld } from "~/features/editor/canvas-geometry";
import { CanvasContextMenu } from "~/features/editor/components/CanvasContextMenu";
import { CanvasOverlay } from "~/features/editor/components/CanvasOverlay";
import { FrameLabel } from "~/features/editor/components/FrameLabel";
import { SelectionChrome } from "~/features/editor/components/SelectionChrome";
import { TextEditor } from "~/features/editor/components/TextEditor";
import { insertImage } from "~/features/editor/insert-layers";
import { useCanvasGestures } from "~/features/editor/use-canvas-gestures";
import { useCanvasWheel } from "~/features/editor/use-canvas-wheel";
import { useEditor, useEditorStore } from "~/features/editor/use-editor";
import {
  useEditorShortcuts,
  zoomToFit,
} from "~/features/editor/use-editor-shortcuts";

const CURSORS = {
  move: "default",
  frame: "crosshair",
  rect: "crosshair",
  ellipse: "crosshair",
  text: "text",
  hand: "grab",
} as const;

export function Canvas() {
  const store = useEditorStore();
  const doc = useEditor((state) => state.doc);
  const pageId = useEditor((state) => state.pageId);
  const selection = useEditor((state) => state.selection);
  const viewport = useEditor((state) => state.viewport);
  const tool = useEditor((state) => state.tool);
  const mode = useEditor((state) => state.mode);
  const editingTextId = useEditor((state) => state.editingTextId);
  const moving = useEditor((state) => state.moving);
  const containerRef = useRef<HTMLDivElement>(null);
  const spaceHeld = useRef(false);
  const [fitted, setFitted] = useState(false);

  useCanvasWheel(store, containerRef);
  useEditorShortcuts(store, containerRef, spaceHeld);
  const gestures = useCanvasGestures(containerRef, store, spaceHeld);

  // The window size is only known in the browser, so the page fits before the first paint
  // and stays hidden until then instead of jumping.
  useLayoutEffect(() => {
    if (containerRef.current) zoomToFit(store, containerRef.current);
    setFitted(true);
  }, [store]);

  const index = useMemo(() => buildDocIndex(doc), [doc]);
  const roots = pageRoots(index, pageId);
  const selected = useMemo(() => new Set(selection), [selection]);
  const fontHrefs = useMemo(
    () => googleFontsHrefs(fontFamiliesOf(doc.nodes, doc.tokens)),
    [doc],
  );
  const dev = mode === "dev";

  const chrome = useCallback(
    (node: DesignNode) =>
      selected.has(node.id) ? (
        <SelectionChrome
          node={node}
          handles={!dev && selection.length === 1 && node.id !== editingTextId}
        />
      ) : null,
    [selected, selection.length, editingTextId, dev],
  );
  // Text inside an instance edits as "<instance id>:<text id>", so the override is written.
  const renderText = useCallback(
    (node: DesignNode, instanceId: string | undefined, content: string) =>
      (instanceId ? `${instanceId}:${node.id}` : node.id) === editingTextId ? (
        <TextEditor node={node} instanceId={instanceId} initial={content} />
      ) : null,
    [editingTextId],
  );

  const grid = 24 * viewport.zoom;
  return (
    <div
      ref={containerRef}
      className="absolute inset-0 touch-none overflow-hidden select-none"
      style={{
        cursor: dev ? "help" : CURSORS[tool],
        backgroundImage:
          viewport.zoom > 0.3
            ? "radial-gradient(circle, color-mix(in oklch, var(--fg) 13%, transparent) 1px, transparent 1.2px)"
            : undefined,
        backgroundSize: `${grid}px ${grid}px`,
        backgroundPosition: `${viewport.x % grid}px ${viewport.y % grid}px`,
      }}
      onPointerDown={gestures.onPointerDown}
      onPointerMove={gestures.onPointerMove}
      onPointerUp={gestures.onPointerUp}
      onPointerLeave={gestures.onPointerLeave}
      onContextMenu={gestures.onContextMenu}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDrop={(event) => {
        const files = [...event.dataTransfer.files].filter((file) =>
          file.type.startsWith("image/"),
        );
        if (files.length === 0 || !containerRef.current) return;
        event.preventDefault();
        const point = clientToWorld(
          containerRef.current,
          viewport,
          event.clientX,
          event.clientY,
        );
        files.forEach(
          (file, position) =>
            void insertImage(store, file, {
              x: point.x + position * 24,
              y: point.y + position * 24,
            }),
        );
      }}
    >
      {fontHrefs.map((href) => (
        <link key={href} rel="stylesheet" href={href} precedence="default" />
      ))}
      <div
        className="absolute top-0 left-0"
        style={
          {
            transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            transformOrigin: "0 0",
            "--zoom": viewport.zoom,
            willChange: moving ? "transform" : undefined,
            visibility: fitted ? "visible" : "hidden",
          } as CSSProperties
        }
      >
        {roots.map((root) => (
          <Fragment key={root.id}>
            {root.type === "frame" ? (
              <FrameLabel node={root} selected={selected.has(root.id)} />
            ) : null}
            <NodeView
              node={root}
              parent={undefined}
              index={index}
              chrome={chrome}
              renderText={renderText}
            />
          </Fragment>
        ))}
        <CanvasOverlay containerRef={containerRef} />
      </div>
      {roots.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="text-fg-muted flex max-w-xs flex-col items-center gap-2 text-center text-sm">
            <span className="text-fg font-medium">An empty page</span>
            Press F and drag to draw a frame, or ask your AI to design it
            through MCP.
          </div>
        </div>
      ) : null}
      <CanvasContextMenu />
    </div>
  );
}
