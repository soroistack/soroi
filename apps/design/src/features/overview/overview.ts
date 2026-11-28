import type { DesignDocument, DesignNode, Op } from "~/features/design/design";
import type { ContrastLevel } from "~/features/dev-mode/specs";
import { findRepeatedParts } from "~/features/components-first/repeated-parts";
import { resolveColor, resolveTextStyle } from "~/features/design/design";
import { childrenOf } from "~/features/design/tree";
import { backdropOf, contrastLevel } from "~/features/dev-mode/specs";
import { contrastRatio } from "~/features/middleware/design-lint";
import { lintDesign } from "~/features/middleware/design-lint";

type ColorUse = { value: string; uses: number; token: string | null };
type TypeUse = {
  key: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  uses: number;
  token: string | null;
};

function colorsOf(node: DesignNode) {
  return [node.props.fill, node.props.color, node.props.stroke?.color].filter(
    (color): color is string => Boolean(color),
  );
}

// One view of everything in a project: screens, components, colors, type, rule findings and repeats.
export function buildOverview(doc: DesignDocument) {
  const screens = doc.pages.flatMap((page) =>
    childrenOf(doc.nodes, null, page.id)
      .filter((node) => node.type === "frame" && !node.props.isComponent)
      .map((node) => ({ node, pageName: page.name })),
  );
  const components = doc.nodes
    .filter((node) => node.props.isComponent)
    .map((node) => ({
      node,
      instances: doc.nodes.filter(
        (other) => other.props.componentId === node.id,
      ).length,
    }));

  const colorUses = new Map<string, ColorUse>();
  for (const token of doc.tokens) {
    if (token.kind === "color")
      colorUses.set(`$${token.name}`, {
        value: token.value,
        uses: 0,
        token: token.name,
      });
  }
  for (const node of doc.nodes) {
    for (const color of colorsOf(node)) {
      const key = color.startsWith("$") ? color : color.toLowerCase();
      const entry = colorUses.get(key) ?? { value: key, uses: 0, token: null };
      entry.uses += 1;
      colorUses.set(key, entry);
    }
  }
  const colors = [...colorUses.values()].sort(
    (a, b) =>
      Number(b.token !== null) - Number(a.token !== null) || b.uses - a.uses,
  );

  const typeUses = new Map<string, TypeUse>();
  for (const token of doc.tokens) {
    if (token.kind !== "text") continue;
    typeUses.set(`style:${token.name}`, {
      key: `style:${token.name}`,
      ...token.value,
      uses: 0,
      token: token.name,
    });
  }
  for (const node of doc.nodes) {
    if (node.type !== "text") continue;
    const style = resolveTextStyle(node, doc.tokens);
    const usesStyle =
      node.props.textStyle &&
      !node.props.fontSize &&
      !node.props.fontFamily &&
      !node.props.fontWeight;
    const key = usesStyle
      ? `style:${node.props.textStyle}`
      : `${style.fontFamily}/${style.fontSize}/${style.fontWeight}/${style.lineHeight}`;
    const entry = typeUses.get(key) ?? { key, ...style, uses: 0, token: null };
    entry.uses += 1;
    typeUses.set(key, entry);
  }
  const type = [...typeUses.values()].sort(
    (a, b) =>
      Number(b.token !== null) - Number(a.token !== null) ||
      b.fontSize - a.fontSize,
  );

  return {
    screens,
    components,
    colors,
    type,
    findings: lintDesign(doc),
    repeated: findRepeatedParts(doc),
  };
}

// Makes a raw color a token and points every layer that uses it at the token.
export function tokenizeColorOps(
  doc: DesignDocument,
  hex: string,
  name: string,
): Op[] {
  const ref = `$${name}`;
  const ops: Op[] = [
    { op: "setToken", token: { kind: "color", name, value: hex } },
  ];
  for (const node of doc.nodes) {
    const props = { ...node.props };
    let changed = false;
    if (props.fill?.toLowerCase() === hex) {
      props.fill = ref;
      changed = true;
    }
    if (props.color?.toLowerCase() === hex) {
      props.color = ref;
      changed = true;
    }
    if (props.stroke?.color.toLowerCase() === hex) {
      props.stroke = { ...props.stroke, color: ref };
      changed = true;
    }
    if (changed) ops.push({ op: "update", id: node.id, patch: { props } });
  }
  return ops;
}

// Makes a raw type combination a text style and points matching text layers at it.
export function tokenizeTypeOps(
  doc: DesignDocument,
  use: TypeUse,
  name: string,
): Op[] {
  const value = {
    fontFamily: use.fontFamily,
    fontSize: use.fontSize,
    fontWeight: use.fontWeight,
    lineHeight: use.lineHeight,
    letterSpacing: 0,
  };
  const ops: Op[] = [{ op: "setToken", token: { kind: "text", name, value } }];
  for (const node of doc.nodes) {
    if (node.type !== "text") continue;
    const style = resolveTextStyle(node, doc.tokens);
    if (
      `${style.fontFamily}/${style.fontSize}/${style.fontWeight}/${style.lineHeight}` !==
      use.key
    )
      continue;
    const {
      fontFamily: _f,
      fontSize: _s,
      fontWeight: _w,
      lineHeight: _l,
      ...rest
    } = node.props;
    ops.push({
      op: "update",
      id: node.id,
      patch: { props: { ...rest, textStyle: name } },
    });
  }
  return ops;
}

export type Overview = ReturnType<typeof buildOverview>;
export type { ColorUse, TypeUse };

export type ContrastPair = {
  key: string;
  text: { hex: string; token: string | null };
  background: { hex: string; token: string | null };
  ratio: number;
  level: ContrastLevel;
  uses: number;
  exampleId: string;
};

// Every text color on every background it sits on, worst first.
export function contrastPairs(doc: DesignDocument): ContrastPair[] {
  const pairs = new Map<string, ContrastPair>();
  for (const node of doc.nodes) {
    if (node.type !== "text") continue;
    const value = node.props.color ?? "#1f1b17";
    const text = {
      hex: (resolveColor(value, doc.tokens) ?? value).toLowerCase(),
      token: value.startsWith("$") ? value.slice(1) : null,
    };
    const background = backdropOf(doc, node);
    const style = resolveTextStyle(node, doc.tokens);
    const large =
      style.fontSize >= 24 ||
      (style.fontSize >= 18.66 && style.fontWeight >= 700);
    const key = `${text.hex}/${background.hex}/${large}`;
    const existing = pairs.get(key);
    if (existing) {
      existing.uses += 1;
      continue;
    }
    const ratio = contrastRatio(text.hex, background.hex) ?? 21;
    pairs.set(key, {
      key,
      text,
      background: { hex: background.hex, token: background.token },
      ratio,
      level: contrastLevel(ratio, large),
      uses: 1,
      exampleId: node.id,
    });
  }
  return [...pairs.values()].sort((a, b) => a.ratio - b.ratio);
}

export type SpacingUse = {
  value: number;
  uses: number;
  onGrid: boolean;
  exampleId: string;
};

// Gaps and paddings in use. Values off the 4px grid are usually a slip.
export function spacingScale(doc: DesignDocument): SpacingUse[] {
  const uses = new Map<number, SpacingUse>();
  for (const node of doc.nodes) {
    const layout = node.props.layout;
    if (!layout) continue;
    for (const value of [layout.gap, ...layout.padding]) {
      if (value <= 0) continue;
      const entry = uses.get(value) ?? {
        value,
        uses: 0,
        onGrid: value % 4 === 0,
        exampleId: node.id,
      };
      entry.uses += 1;
      uses.set(value, entry);
    }
  }
  return [...uses.values()].sort((a, b) => a.value - b.value);
}

// The tokens as JSON, for tools that do not read CSS.
export function tokensJson(doc: DesignDocument) {
  return JSON.stringify(
    {
      colors: Object.fromEntries(
        doc.tokens
          .filter((token) => token.kind === "color")
          .map((token) => [token.name, token.value]),
      ),
      textStyles: Object.fromEntries(
        doc.tokens
          .filter((token) => token.kind === "text")
          .map((token) => [token.name, token.value]),
      ),
    },
    null,
    2,
  );
}
