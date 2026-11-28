import type { CSSProperties } from "react";
import type { DesignNode, Token } from "~/features/design/design";
import {
  fontStack,
  resolveColor,
  resolveTextStyle,
} from "~/features/design/design";

const SHADOWS = {
  sm: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
  md: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
  lg: "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
} as const;

const ALIGN = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
} as const;
const JUSTIFY = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  between: "space-between",
} as const;

// The CSS for one layer on the canvas. It follows the same rules as codegen, so the canvas
// shows what the generated React shows.
export function nodeStyle(
  node: DesignNode,
  parent: DesignNode | undefined,
  tokens: Token[],
  overrideFill?: string,
): CSSProperties {
  const { props } = node;
  const style: CSSProperties = { boxSizing: "border-box" };
  const parentLayout = parent?.props.layout;
  const defaultMode = node.type === "text" ? "hug" : "fixed";
  const w = props.sizing?.w ?? defaultMode;
  const h = props.sizing?.h ?? defaultMode;

  if (!parentLayout) {
    style.position = "absolute";
    style.left = node.x;
    style.top = node.y;
    if (w === "fixed") style.width = node.width;
    if (w === "fill") style.width = "100%";
    if (h === "fixed") style.height = node.height;
    if (h === "fill") style.height = "100%";
  } else {
    style.position = "relative";
    const mainIsWidth = parentLayout.mode === "row";
    const main = mainIsWidth ? w : h;
    const cross = mainIsWidth ? h : w;
    if (main === "fill") style.flex = "1 1 0";
    else if (main === "fixed") {
      style.flexShrink = 0;
      if (mainIsWidth) style.width = node.width;
      else style.height = node.height;
    }
    if (cross === "fill") style.alignSelf = "stretch";
    else if (cross === "fixed") {
      if (mainIsWidth) style.height = node.height;
      else style.width = node.width;
    }
  }
  // A top-level auto layout frame grows with its content, like min-h in the generated code.
  if (!parent && props.layout && h === "fixed") {
    style.minHeight = node.height;
    delete style.height;
  }

  if (props.layout) {
    const { mode, gap, padding, align, justify, wrap } = props.layout;
    style.display = "flex";
    style.flexDirection = mode;
    style.gap = gap;
    style.padding = padding.map((value) => `${value}px`).join(" ");
    style.alignItems = ALIGN[align];
    style.justifyContent = JUSTIFY[justify];
    if (wrap) style.flexWrap = "wrap";
  }

  const fill = resolveColor(overrideFill ?? props.fill, tokens);
  if (fill) style.background = fill;
  if (props.stroke && props.stroke.width > 0) {
    style.border = `${props.stroke.width}px solid ${resolveColor(props.stroke.color, tokens)}`;
  }
  if (node.type === "ellipse") style.borderRadius = "50%";
  else if (props.radius) style.borderRadius = props.radius;
  if (props.shadow) style.boxShadow = SHADOWS[props.shadow];
  if (props.clip) style.overflow = "hidden";
  if (props.opacity !== undefined) style.opacity = props.opacity;

  if (node.type === "text") {
    const text = resolveTextStyle(node, tokens);
    style.fontFamily = fontStack(text.fontFamily);
    style.fontSize = text.fontSize;
    style.fontWeight = text.fontWeight;
    style.lineHeight = text.lineHeight;
    style.letterSpacing = `${text.letterSpacing}em`;
    style.color = resolveColor(props.color, tokens) ?? "#1f1b17";
    style.textAlign = props.textAlign ?? "left";
    style.whiteSpace = w === "hug" ? "pre" : "pre-wrap";
    style.overflowWrap = "break-word";
  }
  return style;
}

// Families used anywhere in the document, for the Google Fonts link.
export function fontFamiliesOf(nodes: DesignNode[], tokens: Token[]) {
  const families = new Set<string>();
  for (const node of nodes)
    if (node.type === "text")
      families.add(resolveTextStyle(node, tokens).fontFamily);
  for (const token of tokens)
    if (token.kind === "text") families.add(token.value.fontFamily);
  return [...families].sort();
}

// Google Fonts rejects a whole request when one family lacks the weight range, so each
// family gets its own links: the plain one always loads, the range one adds the weights.
export function googleFontsHrefs(families: string[]) {
  return families.flatMap((family) => {
    const name = encodeURIComponent(family).replace(/%20/g, "+");
    return [
      `https://fonts.googleapis.com/css2?family=${name}&display=swap`,
      `https://fonts.googleapis.com/css2?family=${name}:wght@100..900&display=swap`,
    ];
  });
}
