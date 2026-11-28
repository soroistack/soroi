import type { DesignDocument, DesignNode, Op } from "~/features/design/design";
import { childrenOf, descendantIds, newNodeId } from "~/features/design/tree";

// Editor commands as pure functions: each returns the ops to apply, or null when it does not fit.

export function isAbsolute(doc: DesignDocument, node: DesignNode) {
  if (!node.parentId) return true;
  const parent = doc.nodes.find((item) => item.id === node.parentId);
  return !parent?.props.layout;
}

// Copies layers with their children. Absolute layers move by `offset`, so the copy is visible.
export function duplicateOps(doc: DesignDocument, ids: string[], offset = 16) {
  const ops: Op[] = [];
  const newIds: string[] = [];
  const roots = topLevelOnly(doc, ids);
  for (const root of roots) {
    const siblings = childrenOf(doc.nodes, root.parentId, root.pageId);
    const lastPosition = siblings.at(-1)?.position ?? root.position;
    const copyTree = (
      node: DesignNode,
      parentId: string | null,
      isRoot: boolean,
    ) => {
      const id = newNodeId();
      const shift = isRoot && isAbsolute(doc, node) ? offset : 0;
      ops.push({
        op: "create",
        node: {
          ...node,
          id,
          parentId,
          x: node.x + shift,
          y: node.y + shift,
          position: isRoot ? lastPosition + 1 : node.position,
          props: { ...node.props },
        },
      });
      for (const child of childrenOf(doc.nodes, node.id))
        copyTree(child, id, false);
      return id;
    };
    newIds.push(copyTree(root, root.parentId, true));
  }
  return { ops, newIds };
}

// Drops ids whose ancestor is also in the list, so a subtree is handled once.
export function topLevelOnly(doc: DesignDocument, ids: string[]) {
  const set = new Set(ids);
  return doc.nodes.filter((node) => {
    if (!set.has(node.id)) return false;
    let parentId = node.parentId;
    while (parentId) {
      if (set.has(parentId)) return false;
      parentId =
        doc.nodes.find((item) => item.id === parentId)?.parentId ?? null;
    }
    return true;
  });
}

// Wraps sibling layers in a new frame that fits around them. Needs an absolute parent.
export function wrapInFrameOps(doc: DesignDocument, ids: string[]) {
  const nodes = topLevelOnly(doc, ids);
  const first = nodes[0];
  if (!first) return null;
  if (
    nodes.some(
      (node) =>
        node.parentId !== first.parentId || node.pageId !== first.pageId,
    )
  )
    return null;
  if (!isAbsolute(doc, first)) return null;
  const left = Math.min(...nodes.map((node) => node.x));
  const top = Math.min(...nodes.map((node) => node.y));
  const right = Math.max(...nodes.map((node) => node.x + node.width));
  const bottom = Math.max(...nodes.map((node) => node.y + node.height));
  const frameId = newNodeId();
  const ops: Op[] = [
    {
      op: "create",
      node: {
        id: frameId,
        pageId: first.pageId,
        parentId: first.parentId,
        position: Math.min(...nodes.map((node) => node.position)),
        type: "frame",
        name: "Frame",
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
        props: {},
      },
    },
    ...nodes.map((node): Op => ({
      op: "update",
      id: node.id,
      patch: { parentId: frameId, x: node.x - left, y: node.y - top },
    })),
  ];
  return { ops, frameId };
}

// A frame becomes a main component in place. Other layers get wrapped in a frame first.
export function makeComponentOps(doc: DesignDocument, ids: string[]) {
  const nodes = topLevelOnly(doc, ids);
  const only = nodes.length === 1 ? nodes[0] : undefined;
  if (only?.type === "frame") {
    if (only.props.isComponent) return null;
    return {
      ops: [
        {
          op: "update",
          id: only.id,
          patch: { props: { ...only.props, isComponent: true } },
        },
      ] as Op[],
      componentId: only.id,
    };
  }
  const wrapped = wrapInFrameOps(doc, ids);
  if (!wrapped) return null;
  const frame = wrapped.ops[0];
  if (frame?.op !== "create") return null;
  frame.node.name = "Component";
  frame.node.props = { isComponent: true };
  return { ops: wrapped.ops, componentId: wrapped.frameId };
}

// Swaps an instance for a plain copy of its component, with the overrides written in.
export function detachInstanceOps(doc: DesignDocument, instanceId: string) {
  const instance = doc.nodes.find((node) => node.id === instanceId);
  const component = doc.nodes.find(
    (node) => node.id === instance?.props.componentId,
  );
  if (!instance || !component) return null;
  const ops: Op[] = [{ op: "delete", id: instance.id }];
  const rootId = newNodeId();
  const overrides = instance.props.overrides ?? {};
  const copy = (node: DesignNode, parentId: string) => {
    for (const child of childrenOf(doc.nodes, node.id)) {
      const id = newNodeId();
      const override = overrides[child.id];
      ops.push({
        op: "create",
        node: {
          ...child,
          id,
          pageId: instance.pageId,
          parentId,
          props: {
            ...child.props,
            ...(override?.content !== undefined
              ? { content: override.content }
              : {}),
            ...(override?.fill ? { fill: override.fill } : {}),
          },
        },
      });
      copy(child, id);
    }
  };
  const {
    isComponent: _isComponent,
    description: _description,
    ...componentProps
  } = component.props;
  ops.push({
    op: "create",
    node: {
      id: rootId,
      pageId: instance.pageId,
      parentId: instance.parentId,
      position: instance.position,
      type: "frame",
      name: instance.name,
      x: instance.x,
      y: instance.y,
      width: instance.width,
      height: instance.height,
      props: {
        ...componentProps,
        ...(instance.props.sizing ? { sizing: instance.props.sizing } : {}),
      },
    },
  });
  copy(component, rootId);
  return { ops, rootId };
}

export function instanceOps(
  doc: DesignDocument,
  component: DesignNode,
  target: { pageId: string; parentId: string | null; x: number; y: number },
) {
  const id = newNodeId();
  const siblings = childrenOf(doc.nodes, target.parentId, target.pageId);
  const op: Op = {
    op: "create",
    node: {
      id,
      pageId: target.pageId,
      parentId: target.parentId,
      position: (siblings.at(-1)?.position ?? -1) + 1,
      type: "instance",
      name: component.name,
      x: target.x,
      y: target.y,
      width: component.width,
      height: component.height,
      props: { componentId: component.id },
    },
  };
  return { ops: [op], id };
}

// Moves a layer one step up or down among its siblings. Up draws it later, on top.
export function reorderOps(doc: DesignDocument, id: string, direction: 1 | -1) {
  const node = doc.nodes.find((item) => item.id === id);
  if (!node) return null;
  const siblings = childrenOf(doc.nodes, node.parentId, node.pageId);
  const index = siblings.findIndex((item) => item.id === id);
  const other = siblings[index + direction];
  if (!other) return null;
  return [
    { op: "update", id: node.id, patch: { position: other.position } },
    { op: "update", id: other.id, patch: { position: node.position } },
  ] as Op[];
}

export function deleteOps(doc: DesignDocument, ids: string[]) {
  return topLevelOnly(doc, ids).map((node): Op => ({
    op: "delete",
    id: node.id,
  }));
}

export function subtreeIds(doc: DesignDocument, id: string) {
  const ids = descendantIds(doc.nodes, id);
  ids.add(id);
  return ids;
}

// Copied layers with their children, kept outside the document so a paste works after a delete.
export type Clipboard = { roots: string[]; nodes: DesignNode[] };

export function copyToClipboard(doc: DesignDocument, ids: string[]): Clipboard {
  const roots = topLevelOnly(doc, ids);
  const nodes = roots.flatMap((root) => {
    const inside = subtreeIds(doc, root.id);
    return doc.nodes.filter((node) => inside.has(node.id));
  });
  return { roots: roots.map((root) => root.id), nodes };
}

// Pastes into `parentId` when given, else next to the originals when they still exist, else on the page.
export function pasteOps(
  doc: DesignDocument,
  clipboard: Clipboard,
  pageId: string,
  parentId: string | null,
) {
  const existing = new Set(
    doc.nodes.filter((node) => node.pageId === pageId).map((node) => node.id),
  );
  const roots = clipboard.nodes.filter((node) =>
    clipboard.roots.includes(node.id),
  );
  const temp: DesignDocument = {
    ...doc,
    nodes: [
      ...doc.nodes.filter(
        (node) => !clipboard.nodes.some((copied) => copied.id === node.id),
      ),
      ...clipboard.nodes.map((node) => {
        if (!clipboard.roots.includes(node.id)) return { ...node, pageId };
        const keepParent =
          parentId === null &&
          node.parentId !== null &&
          existing.has(node.parentId);
        return {
          ...node,
          pageId,
          parentId: parentId ?? (keepParent ? node.parentId : null),
        };
      }),
    ],
  };
  return duplicateOps(
    temp,
    roots.map((root) => root.id),
    parentId ? 0 : 16,
  );
}

export type DropZone = "above" | "below" | "inside";

// Moves a layer in the layer list. "Above" in the list means drawn later, on top.
export function moveLayerOps(
  doc: DesignDocument,
  id: string,
  targetId: string,
  zone: DropZone,
): Op[] | null {
  const node = doc.nodes.find((item) => item.id === id);
  const target = doc.nodes.find((item) => item.id === targetId);
  if (!node || !target || id === targetId) return null;
  if (subtreeIds(doc, id).has(targetId)) return null;
  if (zone === "inside") {
    if (target.type !== "frame") return null;
    const last = childrenOf(doc.nodes, target.id).at(-1);
    return [
      {
        op: "update",
        id,
        patch: {
          parentId: target.id,
          pageId: target.pageId,
          position: (last?.position ?? -1) + 1,
        },
      },
    ];
  }
  const siblings = childrenOf(doc.nodes, target.parentId, target.pageId).filter(
    (item) => item.id !== id,
  );
  const at = siblings.findIndex((item) => item.id === target.id);
  const neighbour = zone === "above" ? siblings[at + 1] : siblings[at - 1];
  const position = neighbour
    ? (target.position + neighbour.position) / 2
    : target.position + (zone === "above" ? 1 : -1);
  return [
    {
      op: "update",
      id,
      patch: { parentId: target.parentId, pageId: target.pageId, position },
    },
  ];
}

export type AlignEdge =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom";

type Size = { width: number; height: number };

// Aligns absolute layers to each other, or one layer to its parent frame. `sizeOf` gives the
// drawn size, because hug layers have no stored size that matches the screen.
export function alignOps(
  doc: DesignDocument,
  ids: string[],
  edge: AlignEdge,
  sizeOf: (node: DesignNode) => Size,
): Op[] {
  const nodes = topLevelOnly(doc, ids).filter((node) => isAbsolute(doc, node));
  if (nodes.length === 0) return [];
  const boxes = nodes.map((node) => ({ node, ...sizeOf(node) }));
  let area: { x: number; y: number; width: number; height: number };
  if (boxes.length === 1) {
    const parent = doc.nodes.find((item) => item.id === nodes[0]!.parentId);
    if (!parent) return [];
    const parentSize = sizeOf(parent);
    area = { x: 0, y: 0, width: parentSize.width, height: parentSize.height };
  } else {
    const left = Math.min(...boxes.map((box) => box.node.x));
    const top = Math.min(...boxes.map((box) => box.node.y));
    area = {
      x: left,
      y: top,
      width: Math.max(...boxes.map((box) => box.node.x + box.width)) - left,
      height: Math.max(...boxes.map((box) => box.node.y + box.height)) - top,
    };
  }
  return boxes.map(({ node, width, height }): Op => {
    const patch: { x?: number; y?: number } = {};
    if (edge === "left") patch.x = area.x;
    if (edge === "center")
      patch.x = Math.round(area.x + (area.width - width) / 2);
    if (edge === "right") patch.x = Math.round(area.x + area.width - width);
    if (edge === "top") patch.y = area.y;
    if (edge === "middle")
      patch.y = Math.round(area.y + (area.height - height) / 2);
    if (edge === "bottom") patch.y = Math.round(area.y + area.height - height);
    return { op: "update", id: node.id, patch };
  });
}

// Spaces three or more absolute layers evenly between the first and the last.
export function distributeOps(
  doc: DesignDocument,
  ids: string[],
  axis: "x" | "y",
  sizeOf: (node: DesignNode) => Size,
): Op[] {
  const nodes = topLevelOnly(doc, ids).filter((node) => isAbsolute(doc, node));
  if (nodes.length < 3) return [];
  const length = (node: DesignNode) =>
    axis === "x" ? sizeOf(node).width : sizeOf(node).height;
  const sorted = [...nodes].sort((a, b) => a[axis] - b[axis]);
  const first = sorted[0]!;
  const last = sorted.at(-1)!;
  const span = last[axis] + length(last) - first[axis];
  const gap =
    (span - sorted.reduce((sum, node) => sum + length(node), 0)) /
    (sorted.length - 1);
  let cursor = first[axis];
  return sorted.map((node): Op => {
    const op: Op = {
      op: "update",
      id: node.id,
      patch: { [axis]: Math.round(cursor) },
    };
    cursor += length(node) + gap;
    return op;
  });
}
