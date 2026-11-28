import { describe, expect, it } from "vitest";
import {
  extractComponentOps,
  findRepeatedParts,
} from "~/features/components-first/repeated-parts";
import { applyOpsLocally } from "~/features/design/apply-local";
import { documentFrom } from "~/features/design/document-fixture";

const row = (label: string, price: string) => ({
  type: "frame" as const,
  name: "Product row",
  width: 350,
  height: 56,
  layout: {
    mode: "row" as const,
    gap: 12,
    padding: [8, 16, 8, 16] as [number, number, number, number],
    align: "center" as const,
    justify: "between" as const,
    wrap: false,
  },
  children: [
    { type: "text" as const, name: "Name", content: label, fontSize: 16 },
    {
      type: "text" as const,
      name: "Price",
      content: price,
      fontSize: 16,
      fontWeight: 600,
    },
  ],
});

describe("findRepeatedParts", () => {
  it("finds frames with the same structure and different texts", () => {
    const { doc } = documentFrom([
      {
        type: "frame",
        name: "Shop",
        width: 390,
        height: 600,
        children: [
          row("Rye loaf", "6.40 €"),
          row("Seed bun", "1.90 €"),
          row("Kringel", "9.80 €"),
        ],
      },
    ]);
    const parts = findRepeatedParts(doc);
    expect(parts).toHaveLength(1);
    expect(parts[0]!.ids).toHaveLength(3);
  });

  it("turns the copies into instances whose texts are overrides", () => {
    const { doc } = documentFrom([
      {
        type: "frame",
        name: "Shop",
        width: 390,
        height: 600,
        children: [row("Rye loaf", "6.40 €"), row("Seed bun", "1.90 €")],
      },
    ]);
    const part = findRepeatedParts(doc)[0]!;
    const next = applyOpsLocally(doc, extractComponentOps(doc, part.ids)!);
    const main = next.nodes.find((node) => node.props.isComponent)!;
    const instance = next.nodes.find((node) => node.type === "instance")!;
    expect(instance.props.componentId).toBe(main.id);
    expect(
      Object.values(instance.props.overrides ?? {}).map((item) => item.content),
    ).toEqual(["Seed bun", "1.90 €"]);
    expect(findRepeatedParts(next)).toEqual([]);
  });
});
