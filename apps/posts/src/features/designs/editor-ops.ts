import type { DesignNode, DesignSpec, Frame } from "~/features/designs/spec";
import { BIND_LABELS } from "~/features/designs/bind";
import { newNodeId } from "~/features/designs/spec";
import { formatById } from "~/features/export/formats";

// Editor changes to a design. Pure, so the editor can keep an undo history of specs.

export type NewNodeKind = "text" | "rect" | "ellipse";

// Adds an element in the middle of the main size. It shows in every size.
export function addNode(spec: DesignSpec, kind: NewNodeKind) {
  const base = formatById(spec.base);
  const id = newNodeId();
  const node: DesignNode =
    kind === "text"
      ? {
          id,
          type: "text",
          name: "Text",
          text: "New text",
          bind: null,
          font: "$body",
          weight: 600,
          size: 56,
          lineHeight: 1.15,
          letterSpacing: 0,
          align: "left",
          color: "$ink",
          line2Color: null,
          uppercase: false,
          x: base.width * 0.15,
          y: base.height * 0.45,
          w: base.width * 0.7,
          h: 70,
          hidden: false,
          opacity: 1,
        }
      : {
          id,
          type: "shape",
          name: kind === "rect" ? "Box" : "Circle",
          shape: kind,
          fill: "$accent",
          radius: kind === "rect" ? "$radius" : 0,
          stroke: null,
          strokeWidth: 0,
          fit: false,
          x: base.width / 2 - 160,
          y: base.height / 2 - 160,
          w: 320,
          h: 320,
          hidden: false,
          opacity: 1,
        };
  return { spec: { ...spec, nodes: [...spec.nodes, node] }, id };
}

export function updateNode(
  spec: DesignSpec,
  id: string,
  patch: Partial<DesignNode>,
): DesignSpec {
  return {
    ...spec,
    nodes: spec.nodes.map((node) =>
      node.id === id ? ({ ...node, ...patch } as DesignNode) : node,
    ),
  };
}

export function removeNodes(spec: DesignSpec, ids: string[]): DesignSpec {
  const gone = new Set(ids);
  const sizes = Object.fromEntries(
    Object.entries(spec.sizes).map(([formatId, frames]) => [
      formatId,
      Object.fromEntries(
        Object.entries(frames ?? {}).filter(([id]) => !gone.has(id)),
      ),
    ]),
  );
  return {
    ...spec,
    nodes: spec.nodes.filter((node) => !gone.has(node.id)),
    sizes,
  };
}

const OFFSET = 24;

// Copies elements just below and right of the originals, in every size they have a frame.
export function duplicateNodes(spec: DesignSpec, ids: string[]) {
  const copies = new Map<string, string>();
  const nodes: DesignNode[] = [];
  for (const node of spec.nodes) {
    nodes.push(node);
    if (!ids.includes(node.id)) continue;
    const id = newNodeId();
    copies.set(node.id, id);
    nodes.push({ ...node, id, x: node.x + OFFSET, y: node.y + OFFSET });
  }
  const sizes = Object.fromEntries(
    Object.entries(spec.sizes).map(([formatId, frames]) => {
      const added: Record<string, Frame> = {};
      for (const [from, to] of copies) {
        const frame = frames?.[from];
        if (frame)
          added[to] = { ...frame, x: frame.x + OFFSET, y: frame.y + OFFSET };
      }
      return [formatId, { ...frames, ...added }];
    }),
  );
  return { spec: { ...spec, nodes, sizes }, ids: [...copies.values()] };
}

// Moves an element one step to the front (1) or the back (-1).
export function moveLayer(spec: DesignSpec, id: string, step: 1 | -1) {
  const nodes = [...spec.nodes];
  const index = nodes.findIndex((node) => node.id === id);
  const target = index + step;
  if (index < 0 || target < 0 || target >= nodes.length) return spec;
  [nodes[index], nodes[target]] = [nodes[target]!, nodes[index]!];
  return { ...spec, nodes };
}

export function nodeLabel(node: DesignNode) {
  if (node.name) return node.name;
  if (node.type === "shape") return node.shape === "ellipse" ? "Circle" : "Box";
  if (node.bind) return BIND_LABELS[node.bind];
  return node.text.split("\n")[0]?.slice(0, 30) || "Text";
}
