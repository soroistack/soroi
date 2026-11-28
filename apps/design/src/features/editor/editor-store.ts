import type { DesignDocument, Op } from "~/features/design/design";
import { applyOpsLocally, inverseOps } from "~/features/design/apply-local";
import { createViewportMotion } from "~/features/editor/viewport-motion";

export type Tool = "move" | "frame" | "rect" | "ellipse" | "text" | "hand";

export type Viewport = { x: number; y: number; zoom: number };

export type Mode = "design" | "dev";

// A line on the canvas in world units, for smart guides.
export type Guide = { x1: number; y1: number; x2: number; y2: number };

export type WorldRect = { x: number; y: number; width: number; height: number };

export type EditorState = {
  doc: DesignDocument;
  pageId: string;
  selection: string[];
  tool: Tool;
  viewport: Viewport;
  editingTextId: string | null;
  // Dev mode is read-only and shows specs, measurements and code.
  mode: Mode;
  hoverId: string | null;
  // Alt held: show distances to the hovered layer, like Figma.
  measuring: boolean;
  guides: Guide[];
  marquee: WorldRect | null;
  contextMenu: { x: number; y: number } | null;
  // The first selected layer's box as drawn. Hug and fill layers have no stored size that matches it.
  selectionBox: WorldRect | null;
  // True while the viewport animates. The canvas becomes one GPU layer then, so zoom stays smooth.
  moving: boolean;
  iconPicker: boolean;
  saveState: "saved" | "saving" | "error";
  canUndo: boolean;
  canRedo: boolean;
};

export type SaveOps = (ops: Op[]) => Promise<{ version: number }>;
export type LoadDocument = () => Promise<DesignDocument>;

// The editor's state outside React. Edits apply locally at once and go to the server in
// batches. Undo replays inverse ops, which also go to the server like any edit.
export function createEditorStore(input: {
  doc: DesignDocument;
  selection?: string[];
  save: SaveOps;
  load: LoadDocument;
  // Uploads an image and returns the URL to use as its src.
  upload: (file: File) => Promise<string>;
  onError: (message: string) => void;
}) {
  const firstPage = input.doc.pages[0]?.id ?? "";
  const selectedNode = input.selection?.[0]
    ? input.doc.nodes.find((node) => node.id === input.selection![0])
    : undefined;
  let state: EditorState = {
    doc: input.doc,
    pageId: selectedNode?.pageId ?? firstPage,
    selection: selectedNode ? [selectedNode.id] : [],
    tool: "move",
    viewport: { x: 80, y: 80, zoom: 1 },
    editingTextId: null,
    mode: "design",
    hoverId: null,
    measuring: false,
    guides: [],
    marquee: null,
    contextMenu: null,
    selectionBox: null,
    moving: false,
    iconPicker: false,
    saveState: "saved",
    canUndo: false,
    canRedo: false,
  };
  const listeners = new Set<() => void>();
  const undoStack: Op[][] = [];
  const redoStack: Op[][] = [];
  let pending: Op[] = [];
  let inFlight = false;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let knownVersion = input.doc.version;
  let latestRemoteVersion = input.doc.version;
  let gestureBase: DesignDocument | null = null;

  function set(patch: Partial<EditorState>) {
    state = {
      ...state,
      ...patch,
      canUndo: undoStack.length > 0,
      canRedo: redoStack.length > 0,
    };
    for (const listener of listeners) listener();
  }

  function queue(ops: Op[]) {
    pending.push(...ops);
    set({ saveState: "saving" });
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => void flush(), 300);
  }

  async function flush() {
    flushTimer = null;
    if (inFlight || pending.length === 0) return;
    const batch = pending;
    pending = [];
    inFlight = true;
    try {
      const result = await input.save(batch);
      knownVersion = Math.max(knownVersion, result.version);
      inFlight = false;
      if (pending.length > 0) return void flush();
      set({ saveState: "saved" });
      if (latestRemoteVersion > knownVersion) await reload();
    } catch (error) {
      inFlight = false;
      pending = [];
      input.onError(
        error instanceof Error ? error.message : "The save failed.",
      );
      set({ saveState: "error" });
      await reload();
    }
  }

  // Replaces the document with the server's copy. Keeps the selection where it still exists.
  async function reload() {
    const doc = await input.load();
    if (pending.length > 0 || inFlight) return;
    knownVersion = doc.version;
    latestRemoteVersion = Math.max(latestRemoteVersion, doc.version);
    const ids = new Set(doc.nodes.map((node) => node.id));
    undoStack.length = 0;
    redoStack.length = 0;
    set({
      doc,
      selection: state.selection.filter((id) => ids.has(id)),
      pageId: doc.pages.some((page) => page.id === state.pageId)
        ? state.pageId
        : (doc.pages[0]?.id ?? ""),
      saveState: "saved",
    });
  }

  function apply(ops: Op[], options: { select?: string[] } = {}) {
    if (ops.length === 0) return;
    undoStack.push(inverseOps(state.doc, ops));
    redoStack.length = 0;
    const doc = applyOpsLocally(state.doc, ops);
    set({ doc, ...(options.select ? { selection: options.select } : {}) });
    queue(ops);
  }

  const motion = createViewportMotion({
    get: () => state.viewport,
    set: (viewport, moving) => set({ viewport, moving }),
  });

  return {
    motion,
    upload: input.upload,
    onError: input.onError,
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set,
    apply,

    // A drag shows its ops on every pointer move but records one undo step at the end.
    beginGesture() {
      gestureBase = state.doc;
    },
    previewGesture(ops: Op[]) {
      if (!gestureBase) return;
      set({ doc: applyOpsLocally(gestureBase, ops) });
    },
    commitGesture(ops: Op[], options: { select?: string[] } = {}) {
      const base = gestureBase;
      gestureBase = null;
      if (!base) return;
      if (ops.length === 0) {
        set({ doc: base });
        return;
      }
      undoStack.push(inverseOps(base, ops));
      redoStack.length = 0;
      set({
        doc: applyOpsLocally(base, ops),
        ...(options.select ? { selection: options.select } : {}),
      });
      queue(ops);
    },
    cancelGesture() {
      if (gestureBase) set({ doc: gestureBase });
      gestureBase = null;
    },

    undo() {
      const ops = undoStack.pop();
      if (!ops) return;
      redoStack.push(inverseOps(state.doc, ops));
      const doc = applyOpsLocally(state.doc, ops);
      const ids = new Set(doc.nodes.map((node) => node.id));
      set({ doc, selection: state.selection.filter((id) => ids.has(id)) });
      queue(ops);
    },
    redo() {
      const ops = redoStack.pop();
      if (!ops) return;
      undoStack.push(inverseOps(state.doc, ops));
      const doc = applyOpsLocally(state.doc, ops);
      const ids = new Set(doc.nodes.map((node) => node.id));
      set({ doc, selection: state.selection.filter((id) => ids.has(id)) });
      queue(ops);
    },

    // Called by the live stream. Reloads when someone else saved, unless local edits wait.
    remoteVersion(version: number) {
      latestRemoteVersion = Math.max(latestRemoteVersion, version);
      if (
        version > knownVersion &&
        pending.length === 0 &&
        !inFlight &&
        !gestureBase
      )
        void reload();
    },
  };
}

export type EditorStore = ReturnType<typeof createEditorStore>;
