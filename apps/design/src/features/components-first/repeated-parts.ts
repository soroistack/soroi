import type { DesignDocument, DesignNode, Op } from "~/features/design/design";
import { childrenOf, newNodeId } from "~/features/design/tree";

export type RepeatedPart = {
  signature: string;
  name: string;
  ids: string[];
  size: number;
};

// The structure of a subtree without its texts and colors: types, sizes, layout and type sizes.
// Two frames with the same signature differ only in content, so they can be one component.
function signature(doc: DesignDocument, node: DesignNode): string {
  const size = `${Math.round(node.width / 4)}x${Math.round(node.height / 4)}`;
  const layout = node.props.layout
    ? `${node.props.layout.mode}:${node.props.layout.gap}:${node.props.layout.padding.join(",")}`
    : "abs";
  const text =
    node.type === "text"
      ? `${node.props.textStyle ?? node.props.fontSize ?? ""}/${node.props.fontWeight ?? ""}`
      : "";
  const instance = node.type === "instance" ? `@${node.props.componentId}` : "";
  const children = childrenOf(doc.nodes, node.id).map((child) =>
    signature(doc, child),
  );
  return `${node.type}(${size}|${layout}|${text}${instance})[${children.join(",")}]`;
}

function insideInstanceOrComponent(doc: DesignDocument, node: DesignNode) {
  let parentId = node.parentId;
  while (parentId) {
    const parent = doc.nodes.find((item) => item.id === parentId);
    if (!parent) return false;
    if (parent.props.isComponent) return true;
    parentId = parent.parentId;
  }
  return false;
}

// Frames that appear two or more times with the same structure and are not components yet.
export function findRepeatedParts(doc: DesignDocument): RepeatedPart[] {
  const groups = new Map<string, DesignNode[]>();
  for (const node of doc.nodes) {
    if (
      node.type !== "frame" ||
      node.parentId === null ||
      node.props.isComponent
    )
      continue;
    if (childrenOf(doc.nodes, node.id).length === 0) continue;
    if (insideInstanceOrComponent(doc, node)) continue;
    const key = signature(doc, node);
    groups.set(key, [...(groups.get(key) ?? []), node]);
  }
  const parts: RepeatedPart[] = [];
  for (const [key, nodes] of groups) {
    if (nodes.length < 2) continue;
    // A repeat inside a bigger repeat is reported with the bigger one.
    const ids = new Set(nodes.map((node) => node.id));
    const outer = nodes.filter((node) => {
      let parentId = node.parentId;
      while (parentId) {
        if (ids.has(parentId)) return false;
        parentId =
          doc.nodes.find((item) => item.id === parentId)?.parentId ?? null;
      }
      return true;
    });
    if (outer.length < 2) continue;
    parts.push({
      signature: key,
      name: outer[0]!.name,
      ids: outer.map((node) => node.id),
      size: key.length,
    });
  }
  // Bigger parts first: pulling those out saves the most.
  const sorted = parts.sort((a, b) => b.size - a.size);
  const covered = new Set<string>();
  return sorted.filter((part) => {
    const inside = part.ids.some((id) => {
      let parentId = doc.nodes.find((node) => node.id === id)?.parentId ?? null;
      while (parentId) {
        if (covered.has(parentId)) return true;
        parentId =
          doc.nodes.find((node) => node.id === parentId)?.parentId ?? null;
      }
      return false;
    });
    if (inside) return false;
    for (const id of part.ids) covered.add(id);
    return true;
  });
}

// The first frame becomes the main component. The others become instances of it,
// and their texts become overrides, so nothing on screen changes.
export function extractComponentOps(doc: DesignDocument, ids: string[]) {
  const [mainId, ...rest] = ids;
  const main = doc.nodes.find((node) => node.id === mainId);
  if (!main) return null;
  const mainTexts = textsInOrder(doc, main);
  const ops: Op[] = [
    {
      op: "update",
      id: main.id,
      patch: { props: { ...main.props, isComponent: true } },
    },
  ];
  for (const id of rest) {
    const copy = doc.nodes.find((node) => node.id === id);
    if (!copy) continue;
    const overrides: Record<string, { content: string }> = {};
    textsInOrder(doc, copy).forEach((text, index) => {
      const target = mainTexts[index];
      if (target && text.props.content !== target.props.content) {
        overrides[target.id] = { content: text.props.content ?? "" };
      }
    });
    ops.push({ op: "delete", id: copy.id });
    ops.push({
      op: "create",
      node: {
        id: newNodeId(),
        pageId: copy.pageId,
        parentId: copy.parentId,
        position: copy.position,
        type: "instance",
        name: copy.name,
        x: copy.x,
        y: copy.y,
        width: copy.width,
        height: copy.height,
        props: {
          componentId: main.id,
          ...(copy.props.sizing ? { sizing: copy.props.sizing } : {}),
          ...(Object.keys(overrides).length > 0 ? { overrides } : {}),
        },
      },
    });
  }
  return ops;
}

function textsInOrder(doc: DesignDocument, root: DesignNode): DesignNode[] {
  return childrenOf(doc.nodes, root.id).flatMap((child) =>
    child.type === "text"
      ? [child]
      : child.type === "frame"
        ? textsInOrder(doc, child)
        : [],
  );
}
