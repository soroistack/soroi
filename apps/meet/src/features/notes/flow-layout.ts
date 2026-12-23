import type { FlowBlock } from "~/features/notes/board";

export const NODE_WIDTH = 184;
export const NODE_HEIGHT = 64;
const GAP_ALONG = 64;
const GAP_ACROSS = 24;
// More steps than this read better from top to bottom.
const MAX_ACROSS_PAGE = 3;
// Room for the links that go back, around the outside.
const BACK_ROOM = 44;

type Placed = { id: string; text: string; x: number; y: number };

// The step of each node: one more than the last node that leads to it. A link that closes a
// circle does not count, so every node gets a step.
function stepsOf(flow: Pick<FlowBlock, "nodes" | "links">) {
  const next = new Map<string, string[]>();
  for (const { from, to } of flow.links) {
    next.set(from, [...(next.get(from) ?? []), to]);
  }
  const state = new Map<string, "open" | "done">();
  const order: string[] = [];
  const forward: { from: string; to: string }[] = [];
  const visit = (id: string) => {
    state.set(id, "open");
    for (const to of next.get(id) ?? []) {
      if (state.get(to) === "open") continue;
      forward.push({ from: id, to });
      if (!state.has(to)) visit(to);
    }
    state.set(id, "done");
    order.unshift(id);
  };
  for (const node of flow.nodes) if (!state.has(node.id)) visit(node.id);

  const steps = new Map(order.map((id) => [id, 0]));
  for (const id of order) {
    for (const link of forward) {
      if (link.from === id)
        steps.set(link.to, Math.max(steps.get(link.to)!, steps.get(id)! + 1));
    }
  }
  return steps;
}

export function flowLayout(flow: Pick<FlowBlock, "nodes" | "links">) {
  const steps = stepsOf(flow);
  const count = Math.max(...steps.values()) + 1;
  const down = count > MAX_ACROSS_PAGE;
  const lanes = Array.from({ length: count }, (_, step) =>
    flow.nodes.filter((node) => steps.get(node.id) === step),
  );
  const along = (down ? NODE_HEIGHT : NODE_WIDTH) + GAP_ALONG;
  const across = (down ? NODE_WIDTH : NODE_HEIGHT) + GAP_ACROSS;
  const widest = Math.max(...lanes.map((lane) => lane.length));

  const nodes: Placed[] = lanes.flatMap((lane, step) =>
    lane.map((node, index) => {
      const a = step * along;
      const b = (index + (widest - lane.length) / 2) * across;
      return { ...node, x: down ? b : a, y: down ? a : b };
    }),
  );
  const at = new Map(nodes.map((node) => [node.id, node]));
  const inner = {
    width: down ? widest * across - GAP_ACROSS : count * along - GAP_ALONG,
    height: down
      ? (count - 1) * along + NODE_HEIGHT
      : widest * across - GAP_ACROSS,
  };
  const goesBack = (link: { from: string; to: string }) =>
    steps.get(link.to)! <= steps.get(link.from)!;

  // Works along the reading direction (a) and across it (b), then turns both into x and y.
  const point = (a: number, b: number) => (down ? `${b} ${a}` : `${a} ${b}`);
  const size = down
    ? { a: NODE_HEIGHT, b: NODE_WIDTH }
    : { a: NODE_WIDTH, b: NODE_HEIGHT };
  const corner = (id: string) => {
    const { x, y } = at.get(id)!;
    return down ? { a: y, b: x } : { a: x, b: y };
  };
  const links = flow.links.map((link) => {
    const from = corner(link.from);
    const to = corner(link.to);
    const back = goesBack(link);
    const start = back
      ? { a: from.a + size.a * 0.65, b: from.b + size.b }
      : { a: from.a + size.a, b: from.b + size.b / 2 };
    const end = back
      ? { a: to.a + size.a * 0.35, b: to.b + size.b }
      : { a: to.a, b: to.b + size.b / 2 };
    const outside = (down ? inner.width : inner.height) + BACK_ROOM;
    const bend = GAP_ALONG / 2;
    const path = back
      ? `M${point(start.a, start.b)}C${point(start.a, outside)} ${point(end.a, outside)} ${point(end.a, end.b)}`
      : `M${point(start.a, start.b)}C${point(start.a + bend, start.b)} ${point(end.a - bend, end.b)} ${point(end.a, end.b)}`;
    const middle = {
      a: (start.a + end.a) / 2,
      // The middle of a cubic curve is three quarters of the way to its control points.
      b: back
        ? ((start.b + end.b) / 2) * 0.25 + outside * 0.75
        : (start.b + end.b) / 2,
    };
    return {
      key: `${link.from}>${link.to}>${link.label ?? ""}`,
      path,
      label: link.label,
      labelX: down ? middle.b : middle.a,
      labelY: down ? middle.a : middle.b,
    };
  });
  const room = flow.links.some(goesBack) ? BACK_ROOM : 0;
  return {
    nodes,
    links,
    width: inner.width + (down ? room : 0),
    height: inner.height + (down ? 0 : room),
  };
}
