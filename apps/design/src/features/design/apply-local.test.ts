import { describe, expect, it } from "vitest";
import { applyOpsLocally, inverseOps } from "~/features/design/apply-local";
import { documentFrom, FIXTURE_PAGE } from "~/features/design/document-fixture";

describe("inverseOps", () => {
  it("restores a deleted subtree with parents before children", () => {
    const { doc, ids } = documentFrom([
      {
        type: "frame",
        name: "Card",
        children: [
          {
            type: "frame",
            name: "Row",
            children: [{ type: "text", content: "Rye" }],
          },
        ],
      },
    ]);
    const ops = [{ op: "delete" as const, id: ids[0]! }];
    const undo = inverseOps(doc, ops);
    const after = applyOpsLocally(doc, ops);
    expect(after.nodes).toHaveLength(0);
    const created = undo
      .filter((op) => op.op === "create")
      .map((op) => (op.op === "create" ? op.node.name : ""));
    expect(created).toEqual(["Card", "Row", "Rye"]);
    expect(applyOpsLocally(after, undo).nodes).toEqual(
      expect.arrayContaining(doc.nodes),
    );
  });

  it("undoes several ops in reverse order", () => {
    const { doc, ids } = documentFrom([{ type: "rect", name: "Box", x: 0 }]);
    const ops = [
      { op: "update" as const, id: ids[0]!, patch: { x: 10 } },
      { op: "update" as const, id: ids[0]!, patch: { x: 20 } },
      {
        op: "createPage" as const,
        id: "00000000-0000-4000-8000-000000000002",
        name: "Flows",
      },
    ];
    const after = applyOpsLocally(doc, ops);
    const restored = applyOpsLocally(after, inverseOps(doc, ops));
    expect(restored.nodes[0]!.x).toBe(0);
    expect(restored.pages.map((page) => page.id)).toEqual([FIXTURE_PAGE]);
  });
});
