import type { DesignDocument, DesignNode } from "~/features/design/design";
import { resolveColor, resolveTextStyle } from "~/features/design/design";
import { ancestorsOf, childrenOf } from "~/features/design/tree";

// Machine checks for the god mode and house rules. Errors block MCP writes.
// Warnings come back with the write and show on the overview page.

export type Finding = {
  rule: string;
  severity: "error" | "warning";
  nodeId: string | null;
  message: string;
};

const BANNED_FONTS = [
  "inter",
  "roboto",
  "arial",
  "helvetica",
  "system-ui",
  "geist",
  "instrument serif",
];
export function isBannedFont(family: string) {
  return BANNED_FONTS.includes(family.trim().toLowerCase());
}

const MONO_HINT = /mono|code/i;
const PLACEHOLDER =
  /\b(john|jane) doe\b|\bacme\b|lorem ipsum|\$99\.99|\b555-\d{4}\b|@example\.com/i;
const FILLER =
  /\b(elevate|unleash|seamless(ly)?|next-gen|revolutioni[sz]e|supercharge|game-?changer)\b/i;
const EMOJI = /\p{Extended_Pictographic}/u;
const DASHES = /[–—]/;

export function lintDesign(
  doc: DesignDocument,
  onlyIds?: Set<string>,
): Finding[] {
  const findings: Finding[] = [];
  const hasColorTokens = doc.tokens.some((token) => token.kind === "color");
  const nodes = onlyIds
    ? doc.nodes.filter((node) => onlyIds.has(node.id))
    : doc.nodes;

  for (const node of nodes) {
    const add = (
      rule: string,
      severity: Finding["severity"],
      message: string,
    ) =>
      findings.push({
        rule,
        severity,
        nodeId: node.id,
        message: `${node.name}: ${message}`,
      });

    for (const color of [
      node.props.fill,
      node.props.color,
      node.props.stroke?.color,
    ]) {
      if (!color) continue;
      if (/^#(000000|ffffff)$/i.test(color))
        add(
          "pure-black-white",
          "warning",
          `uses ${color}. Use a tinted neutral.`,
        );
      else if (!color.startsWith("$") && hasColorTokens)
        add(
          "raw-color",
          "warning",
          `uses ${color}, which is not a color token.`,
        );
      else if (
        color.startsWith("$") &&
        resolveColor(color, doc.tokens) === "#ff00ff"
      )
        add(
          "unknown-token",
          "error",
          `uses ${color}, but the project has no such color token.`,
        );
    }

    if (node.type === "image" && !node.props.alt?.trim())
      add(
        "missing-alt",
        "warning",
        "has no alt text. Say what the image shows.",
      );
    if (node.type !== "text") {
      if (node.type === "frame") checkEqualCards(doc, node, add);
      continue;
    }
    const style = resolveTextStyle(node, doc.tokens);
    if (isBannedFont(style.fontFamily))
      add(
        "banned-font",
        "error",
        `${style.fontFamily} is a banned AI-default font. Pick a face with a reason.`,
      );
    if (
      node.props.textStyle &&
      !doc.tokens.some(
        (token) => token.kind === "text" && token.name === node.props.textStyle,
      )
    )
      add(
        "unknown-token",
        "error",
        `uses text style "${node.props.textStyle}", but the project has no such style.`,
      );
    const content = node.props.content ?? "";
    if (EMOJI.test(content))
      add("emoji", "error", "has an emoji. Use an icon instead.");
    if (PLACEHOLDER.test(content))
      add(
        "placeholder-data",
        "error",
        `has placeholder data ("${content.match(PLACEHOLDER)?.[0]}"). Use realistic data.`,
      );
    if (FILLER.test(content))
      add(
        "filler-copy",
        "error",
        `has filler copy ("${content.match(FILLER)?.[0]}"). Say what the product does.`,
      );
    if (DASHES.test(content))
      add(
        "dash",
        "error",
        'has an em or en dash. Use a comma, a period or "to".',
      );
    if (content.length > 80 && style.fontSize <= 18 && style.lineHeight < 1.5)
      add(
        "line-height",
        "warning",
        `body text has line height ${style.lineHeight}. Use at least 1.5.`,
      );
    checkContrast(doc, node, style, add);
  }

  return [...findings, ...projectFindings(doc)];
}

function projectFindings(doc: DesignDocument): Finding[] {
  const findings: Finding[] = [];
  const families = new Set<string>();
  for (const node of doc.nodes) {
    if (node.type === "text")
      families.add(resolveTextStyle(node, doc.tokens).fontFamily);
  }
  for (const token of doc.tokens) {
    if (token.kind === "text") families.add(token.value.fontFamily);
    if (token.kind === "color" && /^#(000000|ffffff)$/i.test(token.value))
      findings.push({
        rule: "pure-black-white",
        severity: "warning",
        nodeId: null,
        message: `Color token ${token.name} is ${token.value}. Use a tinted neutral.`,
      });
  }
  const display = [...families].filter((family) => !MONO_HINT.test(family));
  if (display.length > 2)
    findings.push({
      rule: "font-families",
      severity: "warning",
      nodeId: null,
      message: `The project uses ${display.length} type families (${display.join(", ")}). Keep it to two plus a mono.`,
    });
  return findings;
}

function checkEqualCards(
  doc: DesignDocument,
  frame: DesignNode,
  add: (rule: string, severity: Finding["severity"], message: string) => void,
) {
  if (frame.props.layout?.mode !== "row") return;
  const children = childrenOf(doc.nodes, frame.id);
  if (children.length !== 3) return;
  const boxes = children.every(
    (child) => child.type === "frame" || child.type === "instance",
  );
  const sameWidth = children.every(
    (child) => Math.abs(child.width - children[0]!.width) <= 1,
  );
  const fill = children.every((child) => child.props.sizing?.w === "fill");
  if (boxes && (sameWidth || fill))
    add(
      "three-cards",
      "warning",
      "is a row of three equal cards. Try a 2-column zig-zag, an asymmetric grid or a divided list.",
    );
}

function checkContrast(
  doc: DesignDocument,
  node: DesignNode,
  style: ReturnType<typeof resolveTextStyle>,
  add: (rule: string, severity: Finding["severity"], message: string) => void,
) {
  const text = resolveColor(node.props.color, doc.tokens);
  if (!text) return;
  const backdrop = ancestorsOf(doc.nodes, node.id).find(
    (ancestor) => ancestor.props.fill,
  );
  const background = resolveColor(backdrop?.props.fill, doc.tokens);
  if (!background) return;
  const ratio = contrastRatio(text, background);
  if (ratio === null) return;
  const large =
    style.fontSize >= 24 ||
    (style.fontSize >= 18.66 && style.fontWeight >= 700);
  const needed = large ? 3 : 4.5;
  if (ratio < needed)
    add(
      "contrast",
      "warning",
      `text contrast is ${ratio.toFixed(2)}:1 on ${backdrop!.name}. It needs ${needed}:1.`,
    );
}

function luminance(hex: string) {
  const match = /^#([0-9a-f]{6})/i.exec(hex);
  if (!match) return null;
  const value = Number.parseInt(match[1]!, 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map(
    (channel) => {
      const c = channel / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    },
  );
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

export function contrastRatio(a: string, b: string) {
  const la = luminance(a);
  const lb = luminance(b);
  if (la === null || lb === null) return null;
  const [light, dark] = la > lb ? [la, lb] : [lb, la];
  return (light + 0.05) / (dark + 0.05);
}
