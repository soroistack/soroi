import type {
  DesignDocument,
  DesignNode,
  TextStyleValue,
} from "~/features/design/design";
import { resolveColor, resolveTextStyle } from "~/features/design/design";
import { ancestorsOf } from "~/features/design/tree";
import { contrastRatio } from "~/features/middleware/design-lint";

// What a developer needs to build one layer: colors, type and box values with the
// Tailwind class for each, so checking a design against code is a copy and compare.

export type ContrastLevel = "AAA" | "AA" | "AA large" | "Fails";

export type ColorSpec = {
  role: "Fill" | "Text" | "Stroke";
  hex: string;
  token: string | null;
  className: string;
  contrast: {
    ratio: number;
    level: ContrastLevel;
    against: { hex: string; token: string | null; layer: string };
  } | null;
};

const PREFIX = { Fill: "bg", Text: "text", Stroke: "border" } as const;

export function contrastLevel(ratio: number, large: boolean): ContrastLevel {
  if (ratio >= 7 || (large && ratio >= 4.5)) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (large && ratio >= 3) return "AA large";
  return "Fails";
}

// The color a text layer sits on: the nearest ancestor with a fill. Layers on the page sit on white.
export function backdropOf(doc: DesignDocument, node: DesignNode) {
  const ancestor = ancestorsOf(doc.nodes, node.id).find(
    (item) => item.props.fill,
  );
  const value = ancestor?.props.fill;
  return {
    hex: (resolveColor(value, doc.tokens) ?? "#ffffff").toLowerCase(),
    token: value?.startsWith("$") ? value.slice(1) : null,
    layer: ancestor?.name ?? "Page",
  };
}

function isLarge(style: Pick<TextStyleValue, "fontSize" | "fontWeight">) {
  return (
    style.fontSize >= 24 || (style.fontSize >= 18.66 && style.fontWeight >= 700)
  );
}

// An instance shows its main component's colors.
function colorSource(doc: DesignDocument, node: DesignNode) {
  if (node.type !== "instance") return node;
  return doc.nodes.find((item) => item.id === node.props.componentId) ?? node;
}

export function colorSpecs(doc: DesignDocument, node: DesignNode): ColorSpec[] {
  const source = colorSource(doc, node);
  const entries: [ColorSpec["role"], string | undefined][] = [
    ["Fill", source.props.fill],
    [
      "Text",
      source.type === "text" ? (source.props.color ?? "#1f1b17") : undefined,
    ],
    ["Stroke", source.props.stroke?.color],
  ];
  return entries.flatMap(([role, value]) => {
    if (!value) return [];
    const hex = (resolveColor(value, doc.tokens) ?? value).toLowerCase();
    const token = value.startsWith("$") ? value.slice(1) : null;
    let contrast: ColorSpec["contrast"] = null;
    if (role === "Text") {
      const against = backdropOf(doc, source);
      const ratio = contrastRatio(hex, against.hex);
      if (ratio !== null)
        contrast = {
          ratio,
          level: contrastLevel(
            ratio,
            isLarge(resolveTextStyle(source, doc.tokens)),
          ),
          against,
        };
    }
    return [
      {
        role,
        hex,
        token,
        className: `${PREFIX[role]}-${token ?? `[${hex}]`}`,
        contrast,
      },
    ];
  });
}

export function typeSpec(doc: DesignDocument, node: DesignNode) {
  if (node.type !== "text") return null;
  const style = resolveTextStyle(node, doc.tokens);
  return {
    ...style,
    textStyle: node.props.textStyle ?? null,
    // Values set on the layer that differ from its text style. Devs must copy these by hand.
    overrides: node.props.textStyle
      ? (
          [
            "fontFamily",
            "fontSize",
            "fontWeight",
            "lineHeight",
            "letterSpacing",
          ] as const
        ).filter((key) => node.props[key] !== undefined)
      : [],
    rem: style.fontSize / 16,
  };
}

export function boxSpec(node: DesignNode) {
  const layout = node.props.layout;
  return {
    width: node.width,
    height: node.height,
    sizing: node.props.sizing ?? null,
    radius: node.type === "ellipse" ? "50%" : (node.props.radius ?? 0),
    padding: layout?.padding ?? null,
    gap: layout?.gap ?? null,
    direction: layout?.mode ?? null,
    align: layout?.align ?? null,
    justify: layout?.justify ?? null,
    opacity: node.props.opacity ?? 1,
    shadow: node.props.shadow ?? null,
    strokeWidth: node.props.stroke?.width ?? 0,
  };
}

export function formatPx(value: number) {
  return `${Math.round(value * 10) / 10}px`;
}
