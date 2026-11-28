import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";
import type { DesignNode, NodeType, Op } from "~/features/design/design";
import type { Rect } from "~/features/editor/canvas-geometry";
import type {
  EditorStore,
  Viewport,
  WorldRect,
} from "~/features/editor/editor-store";
import { useRef } from "react";
import { childrenOf, newNodeId } from "~/features/design/tree";
import { intersects, snapRect } from "~/features/dev-mode/measure";
import {
  chainFromElement,
  clientToWorld,
  nodeIdsAt,
  worldRectOf,
} from "~/features/editor/canvas-geometry";
import { isAbsolute, subtreeIds } from "~/features/editor/edit-ops";

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

type Gesture =
  | { kind: "pan"; startX: number; startY: number; viewport: Viewport }
  | {
      kind: "move";
      startX: number;
      startY: number;
      started: boolean;
      nodes: DesignNode[];
      // Measured when the drag starts: the moving layers' box and the boxes to snap to.
      bounds: WorldRect | null;
      targets: WorldRect[];
    }
  | { kind: "marquee"; start: { x: number; y: number }; base: string[] }
  | {
      kind: "resize";
      startX: number;
      startY: number;
      handle: Handle;
      node: DesignNode;
    }
  | {
      kind: "draw";
      start: { x: number; y: number };
      type: NodeType;
      id: string;
      parent: DesignNode | null;
      origin: { x: number; y: number };
    };

const DRAW_DEFAULTS: Record<
  string,
  { width: number; height: number; props: DesignNode["props"] }
> = {
  frame: { width: 100, height: 100, props: { fill: "#faf8f5" } },
  rect: { width: 100, height: 100, props: { fill: "#d9d4cc" } },
  ellipse: { width: 100, height: 100, props: { fill: "#d9d4cc" } },
  text: {
    width: 0,
    height: 0,
    props: {
      content: "Text",
      color: "#1f1b17",
      fontFamily: "IBM Plex Sans",
      fontSize: 16,
      sizing: { w: "hug", h: "hug" },
    },
  },
};

const NAMES: Record<string, string> = {
  frame: "Frame",
  rect: "Rectangle",
  ellipse: "Ellipse",
  text: "Text",
};

// Picks the layer a click selects, like Figma: the child of a top-level frame, or a sibling
// of the current selection when the person has drilled deeper.
function pickTarget(
  chain: string[],
  byId: Map<string, DesignNode>,
  selection: string[],
) {
  const selected = selection[0] ? byId.get(selection[0]) : undefined;
  if (selected?.parentId) {
    const sibling = chain.find(
      (id) => byId.get(id)?.parentId === selected.parentId,
    );
    if (sibling) return sibling;
  }
  return chain.length > 1 ? chain[1]! : chain[0]!;
}

function boundsOf(rects: WorldRect[]): WorldRect | null {
  if (rects.length === 0) return null;
  const left = Math.min(...rects.map((rect) => rect.x));
  const top = Math.min(...rects.map((rect) => rect.y));
  const right = Math.max(...rects.map((rect) => rect.x + rect.width));
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function useCanvasGestures(
  containerRef: RefObject<HTMLDivElement | null>,
  store: EditorStore,
  spaceHeld: RefObject<boolean>,
) {
  const gesture = useRef<Gesture | null>(null);
  // Pointer events report detail 0 in Chrome, so double clicks are counted here.
  const lastDown = useRef<{ time: number; x: number; y: number } | null>(null);

  function world(event: { clientX: number; clientY: number }) {
    return clientToWorld(
      containerRef.current!,
      store.getState().viewport,
      event.clientX,
      event.clientY,
    );
  }

  // The deepest frame under the pointer that may take new layers.
  function dropFrame(
    event: { clientX: number; clientY: number },
    exclude: Set<string>,
  ) {
    const { doc } = store.getState();
    for (const id of nodeIdsAt(event.clientX, event.clientY)) {
      if (exclude.has(id)) continue;
      const node = doc.nodes.find((item) => item.id === id);
      if (node?.type === "frame" && node.pageId === store.getState().pageId)
        return node;
    }
    return null;
  }

  function originOf(frame: DesignNode | null): { x: number; y: number } {
    if (!frame) return { x: 0, y: 0 };
    const rect = worldRectOf(
      containerRef.current!,
      store.getState().viewport,
      frame.id,
    );
    const border = frame.props.stroke?.width ?? 0;
    return rect ? { x: rect.x + border, y: rect.y + border } : { x: 0, y: 0 };
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const state = store.getState();
    const container = containerRef.current;
    if (!container) return;
    const target = event.target as HTMLElement;
    if (target.closest("[data-text-editor]")) return;
    if (state.editingTextId) {
      // Removing a focused editor fires no blur in Chrome, so it is blurred first to save the text.
      const editor = document.querySelector<HTMLElement>("[data-text-editor]");
      if (editor && document.activeElement === editor) editor.blur();
      else store.set({ editingTextId: null });
    }
    if (state.contextMenu) store.set({ contextMenu: null });

    if (event.button === 1 || state.tool === "hand" || spaceHeld.current) {
      store.motion.stop();
      gesture.current = {
        kind: "pan",
        startX: event.clientX,
        startY: event.clientY,
        viewport: state.viewport,
      };
      container.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button !== 0) return;

    if (state.mode === "dev") {
      const chain = chainFromElement(target, container);
      store.set({ selection: chain.length > 0 ? [chain.at(-1)!] : [] });
      return;
    }

    const handle = target.dataset.handle as Handle | undefined;
    const handleOwner = target.closest<HTMLElement>("[data-handle-owner]")
      ?.dataset.handleOwner;
    if (handle && handleOwner) {
      const found = state.doc.nodes.find((item) => item.id === handleOwner);
      // Hug and fill layers have no stored size that matches the screen, so resizing starts from the DOM.
      const measured = found
        ? worldRectOf(container, state.viewport, found.id)
        : null;
      const node =
        found && measured
          ? { ...found, width: measured.width, height: measured.height }
          : found;
      if (node) {
        store.beginGesture();
        gesture.current = {
          kind: "resize",
          startX: event.clientX,
          startY: event.clientY,
          handle,
          node,
        };
        container.setPointerCapture(event.pointerId);
        return;
      }
    }

    if (state.tool !== "move") {
      const point = world(event);
      const parent = dropFrame(event, new Set());
      const origin = originOf(parent);
      const id = newNodeId();
      gesture.current = {
        kind: "draw",
        start: point,
        type: state.tool as NodeType,
        id,
        parent,
        origin,
      };
      store.beginGesture();
      container.setPointerCapture(event.pointerId);
      return;
    }

    const labelFor =
      target.closest<HTMLElement>("[data-label-for]")?.dataset.labelFor;
    const chain = selectable(
      labelFor ? [labelFor] : chainFromElement(target, container),
    );
    const previous = lastDown.current;
    const double =
      previous !== null &&
      event.timeStamp - previous.time < 400 &&
      Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 4;
    lastDown.current = double
      ? null
      : { time: event.timeStamp, x: event.clientX, y: event.clientY };
    if (double && !labelFor && drillIn(target, chain)) {
      event.preventDefault();
      return;
    }
    if (chain.length === 0) {
      const base = event.shiftKey ? state.selection : [];
      store.set({ selection: base });
      gesture.current = { kind: "marquee", start: world(event), base };
      container.setPointerCapture(event.pointerId);
      return;
    }
    const byId = new Map(state.doc.nodes.map((node) => [node.id, node]));
    // Ctrl or Cmd click picks the deepest layer at once, like Figma's deep select.
    const picked =
      event.metaKey || event.ctrlKey
        ? chain.at(-1)!
        : pickTarget(chain, byId, state.selection);
    let selection = state.selection;
    if (event.shiftKey) {
      selection = selection.includes(picked)
        ? selection.filter((id) => id !== picked)
        : [...selection, picked];
    } else if (!selection.includes(picked)) {
      selection = [picked];
    }
    store.set({ selection });
    const nodes = selection
      .map((id) => byId.get(id))
      .filter((node): node is DesignNode => node !== undefined);
    const moving = nodes.filter((node) => isAbsolute(state.doc, node));
    const bounds = boundsOf(
      moving
        .map((node) => worldRectOf(container, state.viewport, node.id))
        .filter((rect): rect is WorldRect => rect !== null),
    );
    gesture.current = {
      kind: "move",
      startX: event.clientX,
      startY: event.clientY,
      started: false,
      nodes,
      bounds,
      targets: snapTargets(moving),
    };
    container.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current) {
      updateHover(event);
      return;
    }
    const zoom = store.getState().viewport.zoom;
    if (current.kind === "marquee") {
      const point = world(event);
      const rect = {
        x: Math.min(point.x, current.start.x),
        y: Math.min(point.y, current.start.y),
        width: Math.abs(point.x - current.start.x),
        height: Math.abs(point.y - current.start.y),
      };
      const { doc, pageId } = store.getState();
      // Like Figma, a marquee on the page picks top-level layers.
      const hits = doc.nodes
        .filter(
          (node) =>
            node.pageId === pageId &&
            node.parentId === null &&
            !node.props.locked &&
            !node.props.hidden &&
            intersects(rect, node),
        )
        .map((node) => node.id);
      store.set({
        marquee: rect,
        selection: [...new Set([...current.base, ...hits])],
      });
      return;
    }
    if (current.kind === "pan") {
      store.set({
        viewport: {
          ...current.viewport,
          x: current.viewport.x + event.clientX - current.startX,
          y: current.viewport.y + event.clientY - current.startY,
        },
      });
      return;
    }
    if (current.kind === "move") {
      const dx = event.clientX - current.startX;
      const dy = event.clientY - current.startY;
      if (!current.started) {
        if (Math.hypot(dx, dy) < 3) return;
        current.started = true;
        store.beginGesture();
      }
      const snapped = snapMove(current, dx / zoom, dy / zoom, event.altKey);
      store.previewGesture(moveOps(current.nodes, snapped.dx, snapped.dy));
      store.set({ guides: snapped.guides });
      return;
    }
    if (current.kind === "resize") {
      const dx = (event.clientX - current.startX) / zoom;
      const dy = (event.clientY - current.startY) / zoom;
      store.previewGesture(resizeOps(current.node, current.handle, dx, dy));
      return;
    }
    if (current.kind === "draw") {
      store.previewGesture([drawOp(current, world(event), false)]);
    }
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    gesture.current = null;
    containerRef.current?.releasePointerCapture(event.pointerId);
    if (!current || current.kind === "pan") return;
    const zoom = store.getState().viewport.zoom;
    if (current.kind === "marquee") {
      store.set({ marquee: null });
      return;
    }
    if (current.kind === "move") {
      store.set({ guides: [] });
      if (!current.started) return;
      const snapped = snapMove(
        current,
        (event.clientX - current.startX) / zoom,
        (event.clientY - current.startY) / zoom,
        event.altKey,
      );
      const ops = moveOps(current.nodes, snapped.dx, snapped.dy);
      store.commitGesture([...ops, ...reparentOps(current.nodes, event)]);
      return;
    }
    if (current.kind === "resize") {
      const dx = (event.clientX - current.startX) / zoom;
      const dy = (event.clientY - current.startY) / zoom;
      store.commitGesture(resizeOps(current.node, current.handle, dx, dy));
      return;
    }
    const point = world(event);
    const tiny =
      Math.hypot(point.x - current.start.x, point.y - current.start.y) * zoom <
      4;
    const op = drawOp(current, point, tiny);
    store.commitGesture([op], { select: [current.id] });
    store.set({
      tool: "move",
      editingTextId: current.type === "text" ? current.id : null,
    });
  }

  // A locked layer and everything inside it cannot be picked on the canvas, like in Figma.
  function selectable(chain: string[]) {
    const { doc } = store.getState();
    const at = chain.findIndex(
      (id) => doc.nodes.find((node) => node.id === id)?.props.locked,
    );
    return at === -1 ? chain : chain.slice(0, at);
  }

  // The second click of a double-click goes one level into the selection, like Figma.
  // On a text layer it starts editing; inside an instance it edits the text override.
  function drillIn(target: HTMLElement, chain: string[]) {
    const state = store.getState();
    const current = state.selection[0];
    const part = target.closest<HTMLElement>("[data-part-id]");
    if (part && current && part.dataset.partOf === current) {
      const partNode = state.doc.nodes.find(
        (node) => node.id === part.dataset.partId,
      );
      if (partNode?.type === "text") {
        store.set({ editingTextId: `${current}:${partNode.id}` });
        return true;
      }
    }
    const at = current ? chain.indexOf(current) : -1;
    if (at === -1) return false;
    const node = state.doc.nodes.find((item) => item.id === current);
    if (node?.type === "text" && at === chain.length - 1) {
      store.set({ editingTextId: node.id });
      return true;
    }
    const deeper = chain[at + 1];
    if (!deeper) return false;
    const next = state.doc.nodes.find((item) => item.id === deeper);
    store.set({
      selection: [deeper],
      editingTextId: next?.type === "text" ? deeper : null,
    });
    return true;
  }

  // Sibling boxes and the parent's box, which a moving layer snaps to.
  function snapTargets(moving: DesignNode[]) {
    const container = containerRef.current;
    const first = moving[0];
    if (!container || !first) return [];
    const { doc, viewport, pageId } = store.getState();
    const movingIds = new Set(moving.map((node) => node.id));
    const others = doc.nodes.filter(
      (node) =>
        node.pageId === pageId &&
        node.parentId === first.parentId &&
        !movingIds.has(node.id),
    );
    const ids = [
      ...others.map((node) => node.id),
      ...(first.parentId ? [first.parentId] : []),
    ];
    return ids
      .map((id) => worldRectOf(container, viewport, id))
      .filter((rect): rect is WorldRect => rect !== null);
  }

  // Alt turns snapping off for one drag, so a layer can sit 1px off a guide on purpose.
  function snapMove(
    current: Extract<Gesture, { kind: "move" }>,
    dx: number,
    dy: number,
    free: boolean,
  ) {
    if (free || !current.bounds) return { dx, dy, guides: [] };
    const zoom = store.getState().viewport.zoom;
    const moved = {
      ...current.bounds,
      x: current.bounds.x + dx,
      y: current.bounds.y + dy,
    };
    const snap = snapRect(moved, current.targets, 6 / zoom);
    return { dx: dx + snap.dx, dy: dy + snap.dy, guides: snap.guides };
  }

  // The layer under the pointer, picked the way a click would pick it.
  function updateHover(event: ReactPointerEvent<HTMLDivElement>) {
    const container = containerRef.current;
    if (!container) return;
    const state = store.getState();
    const target = event.target as HTMLElement;
    const labelFor =
      target.closest<HTMLElement>("[data-label-for]")?.dataset.labelFor;
    const chain = selectable(
      labelFor ? [labelFor] : chainFromElement(target, container),
    );
    let hoverId: string | null = null;
    if (chain.length > 0) {
      if (
        state.mode === "dev" ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey
      )
        hoverId = chain.at(-1)!;
      else
        hoverId = pickTarget(
          chain,
          new Map(state.doc.nodes.map((node) => [node.id, node])),
          state.selection,
        );
    }
    if (hoverId !== state.hoverId || event.altKey !== state.measuring)
      store.set({ hoverId, measuring: event.altKey });
  }

  function onPointerLeave() {
    if (!gesture.current && store.getState().hoverId)
      store.set({ hoverId: null });
  }

  // Right-click selects what is under the pointer, then opens the menu there.
  function onContextMenu(event: ReactMouseEvent<HTMLDivElement>) {
    event.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const state = store.getState();
    const chain = chainFromElement(event.target as Element, container);
    if (chain.length > 0) {
      const picked =
        state.mode === "dev"
          ? chain.at(-1)!
          : pickTarget(
              chain,
              new Map(state.doc.nodes.map((node) => [node.id, node])),
              state.selection,
            );
      if (!state.selection.includes(picked)) store.set({ selection: [picked] });
    }
    const box = container.getBoundingClientRect();
    store.set({
      contextMenu: { x: event.clientX - box.left, y: event.clientY - box.top },
    });
  }

  function moveOps(nodes: DesignNode[], dx: number, dy: number): Op[] {
    const { doc } = store.getState();
    return nodes
      .filter((node) => isAbsolute(doc, node))
      .map((node) => ({
        op: "update",
        id: node.id,
        patch: { x: Math.round(node.x + dx), y: Math.round(node.y + dy) },
      }));
  }

  // After a drag, a layer that left its frame moves into the frame under the pointer, or onto the page.
  function reparentOps(
    nodes: DesignNode[],
    event: { clientX: number; clientY: number },
  ): Op[] {
    const container = containerRef.current;
    if (!container) return [];
    const { doc, viewport } = store.getState();
    const exclude = new Set(
      nodes.flatMap((node) => [...subtreeIds(doc, node.id)]),
    );
    const target = dropFrame(event, exclude);
    const targetId = target?.id ?? null;
    const ops: Op[] = [];
    for (const node of nodes) {
      if (!isAbsolute(doc, node) || node.parentId === targetId) continue;
      const rect = worldRectOf(container, viewport, node.id);
      if (!rect) continue;
      const origin = originOf(target);
      const siblings = childrenOf(doc.nodes, targetId, node.pageId);
      ops.push({
        op: "update",
        id: node.id,
        patch: {
          parentId: targetId,
          x: Math.round(rect.x - origin.x),
          y: Math.round(rect.y - origin.y),
          position: (siblings.at(-1)?.position ?? -1) + 1,
        },
      });
    }
    return ops;
  }

  function drawOp(
    current: Extract<Gesture, { kind: "draw" }>,
    point: { x: number; y: number },
    useDefault: boolean,
  ): Op {
    const { doc, pageId } = store.getState();
    const defaults = DRAW_DEFAULTS[current.type]!;
    const rect: Rect = useDefault
      ? {
          x: current.start.x,
          y: current.start.y,
          width: defaults.width,
          height: defaults.height,
        }
      : {
          x: Math.min(current.start.x, point.x),
          y: Math.min(current.start.y, point.y),
          width: Math.abs(point.x - current.start.x),
          height: Math.abs(point.y - current.start.y),
        };
    const siblings = childrenOf(doc.nodes, current.parent?.id ?? null, pageId);
    const isText = current.type === "text";
    return {
      op: "create",
      node: {
        id: current.id,
        pageId,
        parentId: current.parent?.id ?? null,
        position: (siblings.at(-1)?.position ?? -1) + 1,
        type: current.type,
        name: NAMES[current.type] ?? "Layer",
        x: Math.round(rect.x - current.origin.x),
        y: Math.round(rect.y - current.origin.y),
        width: isText && useDefault ? 0 : Math.round(rect.width),
        height: isText && useDefault ? 0 : Math.round(rect.height),
        props:
          isText && !useDefault
            ? { ...defaults.props, sizing: { w: "fixed", h: "hug" } }
            : { ...defaults.props },
      },
    };
  }

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerLeave,
    onContextMenu,
  };
}

function resizeOps(
  node: DesignNode,
  handle: Handle,
  dx: number,
  dy: number,
): Op[] {
  let { x, y, width, height } = node;
  if (handle.includes("e")) width = Math.max(1, node.width + dx);
  if (handle.includes("w")) {
    width = Math.max(1, node.width - dx);
    x = node.x + node.width - width;
  }
  if (handle.includes("s")) height = Math.max(1, node.height + dy);
  if (handle.includes("n")) {
    height = Math.max(1, node.height - dy);
    y = node.y + node.height - height;
  }
  const changesWidth = handle.includes("e") || handle.includes("w");
  const changesHeight = handle.includes("n") || handle.includes("s");
  const sizing = node.props.sizing;
  const nextSizing =
    sizing || node.type === "text"
      ? {
          w: changesWidth ? ("fixed" as const) : (sizing?.w ?? "hug"),
          h: changesHeight ? ("fixed" as const) : (sizing?.h ?? "hug"),
        }
      : undefined;
  return [
    {
      op: "update",
      id: node.id,
      patch: {
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height),
        ...(nextSizing ? { props: { ...node.props, sizing: nextSizing } } : {}),
      },
    },
  ];
}
