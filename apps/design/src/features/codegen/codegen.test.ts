import { describe, expect, it } from "vitest";
import {
  generateNodeCode,
  generateProjectCode,
} from "~/features/codegen/codegen";
import { spacingStep } from "~/features/codegen/tailwind-scale";
import { extractComponentOps } from "~/features/components-first/repeated-parts";
import { applyOpsLocally } from "~/features/design/apply-local";
import { documentFrom } from "~/features/design/document-fixture";

const tokens = [
  { kind: "color" as const, name: "paper", value: "#f6f1e9" },
  { kind: "color" as const, name: "ink", value: "#2b2420" },
  {
    kind: "text" as const,
    name: "body",
    value: {
      fontFamily: "IBM Plex Sans",
      fontSize: 16,
      fontWeight: 400,
      lineHeight: 1.5,
      letterSpacing: 0,
    },
  },
];

describe("spacingStep", () => {
  it("snaps pixels to 2px steps of the v4 spacing scale", () => {
    expect(spacingStep(16)).toBe("4");
    expect(spacingStep(14)).toBe("3.5");
    expect(spacingStep(156)).toBe("39");
    expect(spacingStep(15)).toBe("4");
  });
});

describe("generateProjectCode", () => {
  it("turns auto layout, tokens and text styles into native Tailwind classes", () => {
    const { doc } = documentFrom(
      [
        {
          type: "frame",
          name: "Order summary",
          width: 390,
          height: 844,
          fill: "$paper",
          layout: {
            mode: "column",
            gap: 12,
            padding: [24, 20, 24, 20],
            align: "stretch",
            justify: "start",
            wrap: false,
          },
          children: [
            {
              type: "text",
              name: "Title",
              content: "Rye loaf {x2}",
              color: "$ink",
              textStyle: "body",
            },
          ],
        },
      ],
      tokens,
    );
    const { files, rawColors } = generateProjectCode(doc);
    const screen = files.find(
      (file) => file.path === "screens/OrderSummary.tsx",
    )!;
    expect(screen.content).toContain(
      'className="w-97.5 min-h-211 flex flex-col gap-3 px-5 py-6 bg-paper"',
    );
    expect(screen.content).toContain(
      '<p className="font-ibm-plex-sans text-body text-ink">Rye loaf {"{"}x2{"}"}</p>',
    );
    expect(rawColors).toEqual([]);
    const theme = files.find((file) => file.path === "theme.css")!.content;
    expect(theme).toContain("--color-paper: #f6f1e9;");
    expect(theme).toContain("--text-body: 1rem;");
    expect(theme).toContain('--font-ibm-plex-sans: "IBM Plex Sans"');
  });

  it("reports raw colors and keeps them as arbitrary values", () => {
    const { doc } = documentFrom([
      { type: "frame", name: "Card", width: 100, height: 40, fill: "#ABCDEF" },
    ]);
    const { files, rawColors } = generateProjectCode(doc);
    expect(rawColors).toEqual(["#abcdef"]);
    expect(
      files.find((file) => file.path === "screens/Card.tsx")!.content,
    ).toContain("bg-[#abcdef]");
  });

  it("makes text layers component props and passes instance overrides", () => {
    const { doc } = documentFrom([
      {
        type: "frame",
        name: "Menu",
        width: 300,
        height: 200,
        layout: {
          mode: "column",
          gap: 8,
          padding: [0, 0, 0, 0],
          align: "start",
          justify: "start",
          wrap: false,
        },
        children: [
          {
            type: "frame",
            name: "Item",
            width: 300,
            height: 40,
            children: [{ type: "text", name: "Label", content: "Rye loaf" }],
          },
          {
            type: "frame",
            name: "Item",
            width: 300,
            height: 40,
            children: [{ type: "text", name: "Label", content: "Seed bun" }],
          },
        ],
      },
    ]);
    const items = doc.nodes
      .filter((node) => node.name === "Item")
      .map((node) => node.id);
    const extracted = applyOpsLocally(doc, extractComponentOps(doc, items)!);
    const { files } = generateProjectCode(extracted);
    const component = files.find(
      (file) => file.path === "components/Item.tsx",
    )!.content;
    expect(component).toContain(
      'export function Item({ label = "Rye loaf", className = "" }',
    );
    expect(component).toContain(
      '<p className="absolute left-0 top-0 text-base">{label}</p>',
    );
    const screen = files.find(
      (file) => file.path === "screens/Menu.tsx",
    )!.content;
    expect(screen).toContain('import { Item } from "../components/Item";');
    expect(screen).toContain('<Item className="shrink-0" />');
    expect(screen).toContain('<Item label="Seed bun" className="shrink-0" />');
  });

  it("returns the component and its dependencies for one layer", () => {
    const { doc, ids } = documentFrom([
      {
        type: "frame",
        name: "Badge",
        width: 80,
        height: 24,
        radius: 999,
        isComponent: true,
      },
    ]);
    const result = generateNodeCode(doc, ids[0]!)!;
    expect(result.files.map((file) => file.path)).toEqual([
      "components/Badge.tsx",
      "theme.css",
    ]);
    expect(result.files[0]!.content).toContain("rounded-full");
  });
});
