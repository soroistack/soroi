import type { DesignNode } from "~/features/design/design";
import type { AlignEdge, Clipboard } from "~/features/editor/edit-ops";
import type { EditorStore } from "~/features/editor/editor-store";
import { generateNodeCode, classesForNode } from "~/features/codegen/codegen";
import {
  alignOps,
  copyToClipboard,
  distributeOps,
  deleteOps,
  duplicateOps,
  makeComponentOps,
  pasteOps,
  reorderOps,
  wrapInFrameOps,
} from "~/features/editor/edit-ops";

// Editor commands shared by the keyboard shortcuts, the context menu and the panels.

let clipboard: Clipboard | null = null;

function selectedNodes(store: EditorStore) {
  const { doc, selection } = store.getState();
  return doc.nodes.filter((node) => selection.includes(node.id));
}

// The size a layer is drawn at, read from the canvas. Falls back to the stored size.
function drawnSize(store: EditorStore) {
  return (node: DesignNode) => {
    const element = document.querySelector<HTMLElement>(
      `[data-node-id="${CSS.escape(node.id)}"]`,
    );
    if (!element) return { width: node.width, height: node.height };
    const zoom = store.getState().viewport.zoom;
    const box = element.getBoundingClientRect();
    return { width: box.width / zoom, height: box.height / zoom };
  };
}

export const commands = {
  align(store: EditorStore, edge: AlignEdge) {
    const { doc, selection } = store.getState();
    store.apply(alignOps(doc, selection, edge, drawnSize(store)));
  },
  distribute(store: EditorStore, axis: "x" | "y") {
    const { doc, selection } = store.getState();
    store.apply(distributeOps(doc, selection, axis, drawnSize(store)));
  },
  toggleProp(store: EditorStore, prop: "hidden" | "locked") {
    const selected = selectedNodes(store);
    if (selected.length === 0) return;
    const on = !selected.every((node) => node.props[prop]);
    store.apply(
      selected.map((node) => {
        const props = { ...node.props };
        if (on) props[prop] = true;
        else delete props[prop];
        return { op: "update" as const, id: node.id, patch: { props } };
      }),
    );
  },
  copy(store: EditorStore) {
    const { doc, selection } = store.getState();
    if (selection.length > 0) clipboard = copyToClipboard(doc, selection);
  },
  canPaste() {
    return clipboard !== null;
  },
  paste(store: EditorStore) {
    if (!clipboard) return;
    const { doc, pageId } = store.getState();
    const selected = selectedNodes(store);
    const target =
      selected.length === 1 && selected[0]!.type === "frame"
        ? selected[0]!.id
        : null;
    const { ops, newIds } = pasteOps(doc, clipboard, pageId, target);
    store.apply(ops, { select: newIds });
  },
  duplicate(store: EditorStore) {
    const { doc, selection } = store.getState();
    const { ops, newIds } = duplicateOps(doc, selection);
    store.apply(ops, { select: newIds });
  },
  remove(store: EditorStore) {
    const { doc, selection } = store.getState();
    store.apply(deleteOps(doc, selection), { select: [] });
  },
  frameSelection(store: EditorStore) {
    const result = wrapInFrameOps(
      store.getState().doc,
      store.getState().selection,
    );
    if (result) store.apply(result.ops, { select: [result.frameId] });
  },
  makeComponent(store: EditorStore) {
    const result = makeComponentOps(
      store.getState().doc,
      store.getState().selection,
    );
    if (result) store.apply(result.ops, { select: [result.componentId] });
  },
  toggleAutoLayout(store: EditorStore) {
    const selected = selectedNodes(store);
    const frame =
      selected.length === 1 && selected[0]!.type === "frame"
        ? selected[0]!
        : null;
    if (!frame) return;
    const { layout: _layout, ...rest } = frame.props;
    store.apply([
      {
        op: "update",
        id: frame.id,
        patch: {
          props: frame.props.layout
            ? rest
            : {
                ...frame.props,
                layout: {
                  mode: "column",
                  gap: 8,
                  padding: [16, 16, 16, 16],
                  align: "start",
                  justify: "start",
                  wrap: false,
                },
              },
        },
      },
    ]);
  },
  reorder(store: EditorStore, direction: 1 | -1) {
    const { doc, selection } = store.getState();
    const ops = selection[0] ? reorderOps(doc, selection[0], direction) : null;
    if (ops) store.apply(ops);
  },
  toggleMode(store: EditorStore) {
    const { mode } = store.getState();
    store.set({
      mode: mode === "dev" ? "design" : "dev",
      tool: "move",
      editingTextId: null,
    });
  },
  classesText(store: EditorStore) {
    const { doc, selection } = store.getState();
    return selection[0]
      ? (classesForNode(doc, selection[0])?.all.join(" ") ?? "")
      : "";
  },
  reactText(store: EditorStore) {
    const { doc, selection } = store.getState();
    if (!selection[0]) return "";
    return generateNodeCode(doc, selection[0])?.files[0]?.content ?? "";
  },
};
