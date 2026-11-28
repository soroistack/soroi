import type { RefObject } from "react";
import type {
  EditorStore,
  Tool,
  WorldRect,
} from "~/features/editor/editor-store";
import { useEffect } from "react";
import { fitViewport } from "~/features/editor/canvas-geometry";
import { isAbsolute } from "~/features/editor/edit-ops";
import { commands } from "~/features/editor/editor-commands";
import { insertImage } from "~/features/editor/insert-layers";

const TOOL_KEYS: Record<string, Tool> = {
  v: "move",
  f: "frame",
  a: "frame",
  r: "rect",
  o: "ellipse",
  t: "text",
  h: "hand",
};

function typingIn(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  if (!element) return false;
  return (
    element.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName)
  );
}

// Fits boxes into the part of the canvas the floating panels leave free.
function fitRects(
  store: EditorStore,
  container: HTMLElement,
  rects: WorldRect[],
  animate: boolean,
  maxZoom = 2,
) {
  if (rects.length === 0) return;
  const fitted = fitViewport(
    rects,
    container.clientWidth - 600,
    container.clientHeight - 80,
  );
  const zoom = Math.min(fitted.zoom, maxZoom);
  const scale = zoom / fitted.zoom;
  // Recenters after a capped zoom, so a small selection lands in the middle.
  const centerX = (container.clientWidth - 600) / 2;
  const centerY = (container.clientHeight - 80) / 2;
  const viewport = {
    zoom,
    x: centerX - (centerX - fitted.x) * scale + 290,
    y: centerY - (centerY - fitted.y) * scale + 20,
  };
  if (animate) store.motion.animateTo(viewport);
  else store.set({ viewport });
}

export function zoomToFit(
  store: EditorStore,
  container: HTMLElement,
  animate = false,
) {
  const { doc, pageId } = store.getState();
  fitRects(
    store,
    container,
    doc.nodes.filter(
      (node) => node.pageId === pageId && node.parentId === null,
    ),
    animate,
  );
}

export function zoomToSelection(store: EditorStore, container: HTMLElement) {
  const { selectionBox } = store.getState();
  if (selectionBox) fitRects(store, container, [selectionBox], true, 4);
}

// Figma's shortcuts. It listens on window because the canvas does not hold focus.
export function useEditorShortcuts(
  store: EditorStore,
  containerRef: RefObject<HTMLDivElement | null>,
  spaceHeld: RefObject<boolean>,
) {
  useEffect(() => {
    function zoomBy(factor: number) {
      const container = containerRef.current;
      if (!container) return;
      store.motion.zoomAt(
        factor,
        container.clientWidth / 2,
        container.clientHeight / 2,
      );
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.code === "Space" && !typingIn(event.target)) {
        spaceHeld.current = true;
        if (containerRef.current) containerRef.current.style.cursor = "grab";
        event.preventDefault();
        return;
      }
      if (typingIn(event.target)) return;
      const state = store.getState();
      const { doc, selection } = state;
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      const selected = doc.nodes.filter((node) => selection.includes(node.id));
      const editing = state.mode === "design";

      if (key === "alt" && !state.measuring) store.set({ measuring: true });

      // Navigation and view keys work in both modes.
      if (mod && (key === "=" || key === "+")) {
        event.preventDefault();
        zoomBy(1.25);
        return;
      }
      if (mod && key === "-") {
        event.preventDefault();
        zoomBy(0.8);
        return;
      }
      if (mod && key === "0") {
        event.preventDefault();
        zoomBy(1 / state.viewport.zoom);
        return;
      }
      if (event.shiftKey && event.code === "Digit1") {
        if (containerRef.current) zoomToFit(store, containerRef.current, true);
        return;
      }
      if (event.shiftKey && event.code === "Digit2") {
        if (containerRef.current) zoomToSelection(store, containerRef.current);
        return;
      }
      if (event.shiftKey && !mod && key === "d") {
        commands.toggleMode(store);
        return;
      }
      if (mod && key === "c") {
        commands.copy(store);
        return;
      }
      if (key === "escape") {
        if (state.contextMenu) return store.set({ contextMenu: null });
        const parentId = selected[0]?.parentId;
        store.set({ selection: parentId ? [parentId] : [], tool: "move" });
        return;
      }
      if (!editing) return;

      if (mod && key === "z") {
        event.preventDefault();
        if (event.shiftKey) store.redo();
        else store.undo();
        return;
      }
      if (mod && key === "y") {
        event.preventDefault();
        store.redo();
        return;
      }
      if (mod && key === "d") {
        event.preventDefault();
        commands.duplicate(store);
        return;
      }
      // Ctrl+V is handled by the paste event, which also sees image files.
      if (mod && key === "v") return;
      if (mod && event.shiftKey && (key === "h" || key === "l")) {
        event.preventDefault();
        commands.toggleProp(store, key === "h" ? "hidden" : "locked");
        return;
      }
      // Alt changes event.key on macOS, so the align keys match the physical key.
      const physical = event.code.replace("Key", "").toLowerCase();
      if (
        event.altKey &&
        !mod &&
        ["a", "d", "w", "s", "h", "v"].includes(physical)
      ) {
        event.preventDefault();
        const edges = {
          a: "left",
          d: "right",
          w: "top",
          s: "bottom",
          h: "center",
          v: "middle",
        } as const;
        commands.align(store, edges[physical as keyof typeof edges]);
        return;
      }
      if (mod && event.altKey && key === "k") {
        event.preventDefault();
        commands.makeComponent(store);
        return;
      }
      if (mod && event.altKey && key === "g") {
        event.preventDefault();
        commands.frameSelection(store);
        return;
      }
      if (mod && (key === "]" || key === "[")) {
        event.preventDefault();
        commands.reorder(store, key === "]" ? 1 : -1);
        return;
      }
      if (mod && event.shiftKey && key === "k") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>("[data-image-input]")?.click();
        return;
      }
      if (mod || event.altKey) return;

      if (event.shiftKey && key === "i") {
        store.set({ iconPicker: !state.iconPicker });
        return;
      }
      if (event.shiftKey && key === "a") {
        commands.toggleAutoLayout(store);
        return;
      }
      if (key === "delete" || key === "backspace") {
        commands.remove(store);
        return;
      }
      if (key === "enter") {
        const first = selected[0];
        if (!first) return;
        if (event.shiftKey) {
          if (first.parentId) store.set({ selection: [first.parentId] });
        } else if (first.type === "text") {
          store.set({ editingTextId: first.id });
        } else {
          const child = doc.nodes
            .filter((node) => node.parentId === first.id)
            .sort((a, b) => a.position - b.position)[0];
          if (child) store.set({ selection: [child.id] });
        }
        return;
      }
      if (key.startsWith("arrow")) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const dx =
          key === "arrowleft" ? -step : key === "arrowright" ? step : 0;
        const dy = key === "arrowup" ? -step : key === "arrowdown" ? step : 0;
        store.apply(
          selected
            .filter((node) => isAbsolute(doc, node))
            .map((node) => ({
              op: "update" as const,
              id: node.id,
              patch: { x: node.x + dx, y: node.y + dy },
            })),
        );
        return;
      }
      const tool = TOOL_KEYS[key];
      if (tool) store.set({ tool });
    }

    function onKeyUp(event: KeyboardEvent) {
      if (event.code === "Space") {
        spaceHeld.current = false;
        if (containerRef.current) containerRef.current.style.cursor = "";
      }
      if (event.key === "Alt" && store.getState().measuring)
        store.set({ measuring: false });
    }

    // An image on the system clipboard becomes an image layer; otherwise Kata's own layers paste.
    function onPaste(event: ClipboardEvent) {
      if (typingIn(event.target) || store.getState().mode !== "design") return;
      const file = [...(event.clipboardData?.files ?? [])].find((item) =>
        item.type.startsWith("image/"),
      );
      event.preventDefault();
      if (file) void insertImage(store, file);
      else commands.paste(store);
    }

    function onBlur() {
      if (store.getState().measuring) store.set({ measuring: false });
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("paste", onPaste);
    };
  }, [store, containerRef, spaceHeld]);
}
