import type {
  DesignNode,
  NodeProps,
  NodeType,
  Op,
} from "~/features/design/design";
import { z } from "zod/v4";
import { NODE_TYPES, nodePropsSchema } from "~/features/design/design";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export function newNodeId() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

export function childrenOf(
  nodes: DesignNode[],
  parentId: string | null,
  pageId?: string,
) {
  return nodes
    .filter(
      (node) =>
        node.parentId === parentId &&
        (pageId === undefined || node.pageId === pageId),
    )
    .sort((a, b) => a.position - b.position);
}

export function descendantIds(nodes: DesignNode[], id: string) {
  const result = new Set<string>();
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const node of nodes) {
      if (node.parentId === current && !result.has(node.id)) {
        result.add(node.id);
        stack.push(node.id);
      }
    }
  }
  return result;
}

export function ancestorsOf(nodes: DesignNode[], id: string) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const result: DesignNode[] = [];
  let current = byId.get(id);
  while (current?.parentId) {
    const parent = byId.get(current.parentId);
    if (!parent) break;
    result.push(parent);
    current = parent;
  }
  return result;
}

// The nested shape MCP clients read and write. Props sit next to the tree fields.
export type NodeInput = {
  id?: string;
  type: NodeType;
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  children?: NodeInput[];
} & NodeProps;

export const nodeInputSchema: z.ZodType<NodeInput> = z.lazy(() =>
  nodePropsSchema.extend({
    id: z.string().optional(),
    type: z.enum(NODE_TYPES),
    name: z.string().trim().min(1).max(120).optional(),
    x: z.number().optional(),
    y: z.number().optional(),
    width: z.number().min(0).optional(),
    height: z.number().min(0).optional(),
    children: z.array(nodeInputSchema).optional(),
  }),
) as z.ZodType<NodeInput>;

const DEFAULT_NAMES: Record<NodeType, string> = {
  frame: "Frame",
  rect: "Rectangle",
  ellipse: "Ellipse",
  text: "Text",
  instance: "Instance",
  icon: "Icon",
  image: "Image",
};

// Turns nested input into create ops. Ids are new, so the same input can be added twice.
export function inputToOps(
  inputs: NodeInput[],
  target: { pageId: string; parentId: string | null; startPosition: number },
) {
  const ops: Op[] = [];
  const ids: string[] = [];
  const walk = (
    input: NodeInput,
    parentId: string | null,
    position: number,
  ) => {
    const {
      type,
      name,
      x,
      y,
      width,
      height,
      children,
      id: _id,
      ...props
    } = input;
    const id = newNodeId();
    const isText = type === "text";
    ops.push({
      op: "create",
      node: {
        id,
        type,
        name:
          name ??
          (isText && props.content
            ? props.content.slice(0, 40)
            : DEFAULT_NAMES[type]),
        x: x ?? 0,
        y: y ?? 0,
        width: width ?? (isText ? 0 : type === "icon" ? 24 : 100),
        height: height ?? (isText ? 0 : type === "icon" ? 24 : 100),
        parentId,
        pageId: target.pageId,
        position,
        props: {
          ...(isText && !props.sizing && width === undefined
            ? { sizing: { w: "hug" as const, h: "hug" as const } }
            : {}),
          ...props,
        },
      },
    });
    (children ?? []).forEach((child, index) => walk(child, id, index));
    return id;
  };
  inputs.forEach((input, index) => {
    ids.push(walk(input, target.parentId, target.startPosition + index));
  });
  return { ops, ids };
}

// The reverse of inputToOps, for MCP reads. Depth 0 returns the node without children.
export function nodeToInput(
  nodes: DesignNode[],
  node: DesignNode,
  depth: number,
): NodeInput {
  const children = depth > 0 ? childrenOf(nodes, node.id) : [];
  return {
    id: node.id,
    type: node.type,
    name: node.name,
    x: round(node.x),
    y: round(node.y),
    width: round(node.width),
    height: round(node.height),
    ...node.props,
    ...(children.length > 0
      ? {
          children: children.map((child) =>
            nodeToInput(nodes, child, depth - 1),
          ),
        }
      : {}),
  };
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

// "Shop home" -> "ShopHome", for component and file names.
export function pascalName(name: string, fallback = "Component") {
  const words = name
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const joined = words
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join("");
  const ascii = joined.normalize("NFKD").replace(/[^A-Za-z0-9]/g, "");
  if (!ascii) return fallback;
  return /^[0-9]/.test(ascii) ? `${fallback}${ascii}` : ascii;
}
