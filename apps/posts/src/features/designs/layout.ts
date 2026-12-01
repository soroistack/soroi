import type { DesignNode, DesignSpec, Frame } from "~/features/designs/spec";
import { formatById } from "~/features/export/formats";

// Every size of a design comes from its main size. A size someone adjusted keeps its own frames.

interface Size {
  id?: string;
  width: number;
  height: number;
}

export type SizeState = "main" | "adjusted" | "auto";

export function sizeState(spec: DesignSpec, formatId: string): SizeState {
  if (formatId === spec.base) return "main";
  return spec.sizes[formatId] ? "adjusted" : "auto";
}

function baseFrame(node: DesignNode): Frame {
  return {
    x: node.x,
    y: node.y,
    w: node.w,
    h: node.h,
    ...(node.type === "text" ? { size: node.size } : {}),
    hidden: node.hidden,
  };
}

// Scales the whole main composition to fit the size and centers it. Fit shapes cover the canvas.
export function autoFit(node: DesignNode, from: Size, to: Size): Frame {
  if (node.type === "shape" && node.fit) {
    return { x: 0, y: 0, w: to.width, h: to.height, hidden: node.hidden };
  }
  const scale = Math.min(to.width / from.width, to.height / from.height);
  const offsetX = (to.width - from.width * scale) / 2;
  const offsetY = (to.height - from.height * scale) / 2;
  return {
    x: node.x * scale + offsetX,
    y: node.y * scale + offsetY,
    w: node.w * scale,
    h: node.h * scale,
    ...(node.type === "text" ? { size: node.size * scale } : {}),
    hidden: node.hidden,
  };
}

// The frame of every element in one size, keyed by element id.
export function framesFor(spec: DesignSpec, size: Size): Record<string, Frame> {
  const base = formatById(spec.base);
  const own = size.id ? spec.sizes[size.id] : undefined;
  const isBase = size.id === spec.base;
  return Object.fromEntries(
    spec.nodes.map((node) => {
      if (isBase) return [node.id, baseFrame(node)];
      const stored = own?.[node.id];
      // A node hidden everywhere stays hidden in adjusted sizes too.
      const frame = stored
        ? { ...stored, hidden: node.hidden || stored.hidden }
        : autoFit(node, base, size);
      return [node.id, frame];
    }),
  );
}

// Applies frame changes in one size. The main size writes into the elements; another size
// keeps every element's frame from then on, so later main edits do not move it.
export function withFrames(
  spec: DesignSpec,
  formatId: string,
  changes: Record<string, Frame>,
): DesignSpec {
  if (formatId === spec.base) {
    return {
      ...spec,
      nodes: spec.nodes.map((node) => {
        const frame = changes[node.id];
        if (!frame) return node;
        return {
          ...node,
          x: frame.x,
          y: frame.y,
          w: frame.w,
          h: frame.h,
          ...(node.type === "text" && frame.size ? { size: frame.size } : {}),
        };
      }),
    };
  }
  const format = formatById(formatId);
  const current = framesFor(spec, format);
  const frames = Object.fromEntries(
    Object.entries({ ...current, ...changes }).map(([id, frame]) => {
      const { hidden, ...rest } = frame;
      // Hidden everywhere lives on the element. Only a per-size hide is stored here.
      const node = spec.nodes.find((item) => item.id === id);
      return [id, hidden && !node?.hidden ? { ...rest, hidden } : rest];
    }),
  );
  return { ...spec, sizes: { ...spec.sizes, [formatId]: frames } };
}

// Drops a size's own frames, so it follows the main size again.
export function resetSize(spec: DesignSpec, formatId: string): DesignSpec {
  const sizes = { ...spec.sizes };
  delete sizes[formatId];
  return { ...spec, sizes };
}
