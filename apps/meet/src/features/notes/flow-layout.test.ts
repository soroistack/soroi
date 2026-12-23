import { describe, expect, it } from "vitest";
import { flowLayout } from "~/features/notes/flow-layout";

const node = (id: string) => ({ id, text: id });

describe("flowLayout", () => {
  it("puts a node after everything that leads to it", () => {
    const { nodes } = flowLayout({
      nodes: [node("ship"), node("build"), node("test"), node("plan")],
      links: [
        { from: "plan", to: "build" },
        { from: "build", to: "test" },
        { from: "test", to: "ship" },
        { from: "plan", to: "ship" },
      ],
    });
    const y = Object.fromEntries(nodes.map((item) => [item.id, item.y]));
    expect(y.plan).toBeLessThan(y.build!);
    expect(y.build).toBeLessThan(y.test!);
    expect(y.test).toBeLessThan(y.ship!);
  });

  it("places every node of a circle once, without overlap", () => {
    const { nodes, links } = flowLayout({
      nodes: [node("a"), node("b"), node("c")],
      links: [
        { from: "a", to: "b" },
        { from: "b", to: "c" },
        { from: "c", to: "a" },
        { from: "a", to: "a" },
      ],
    });
    expect(new Set(nodes.map((item) => `${item.x},${item.y}`)).size).toBe(3);
    expect(links).toHaveLength(4);
    expect(links.every((link) => !link.path.includes("NaN"))).toBe(true);
  });
});
