import type { CopyInput } from "~/features/copies/copy";
import type { Bind, TextNode } from "~/features/designs/spec";
import type { Language } from "~/features/languages/language";

export const BIND_LABELS: Record<Bind, string> = {
  kicker: "Kicker",
  headline: "Headline",
  body: "Body",
  cta: "Button",
  point1: "Point 1",
  point1Text: "Point 1 text",
  point2: "Point 2",
  point2Text: "Point 2 text",
  point3: "Point 3",
  point3Text: "Point 3 text",
  brand: "Brand",
  footer: "Footer",
};

function pointOf(bind: Bind): { index: number; key: "title" | "text" } | null {
  const match = /^point([123])(Text)?$/.exec(bind);
  if (!match) return null;
  return { index: Number(match[1]) - 1, key: match[2] ? "text" : "title" };
}

// The text an element shows: its own, or the bound field when that has a value.
export function textFor(
  node: TextNode,
  copy: CopyInput | null,
  brand: string,
  language: Language | null,
) {
  const bound = boundText(node.bind, copy, brand, language);
  return bound === null || bound === "" ? node.text : bound;
}

function boundText(
  bind: Bind | null,
  copy: CopyInput | null,
  brand: string,
  language: Language | null,
): string | null {
  if (!bind) return null;
  if (bind === "brand") return brand;
  if (bind === "footer") return language?.footer ?? null;
  if (!copy) return null;
  const point = pointOf(bind);
  if (point) return copy.points[point.index]?.[point.key] ?? null;
  return copy[bind as "kicker" | "headline" | "body" | "cta"];
}

// Only copy fields can change from the canvas. Brand and footer belong to the post and the language.
export function editableBind(bind: Bind | null) {
  return bind !== "brand" && bind !== "footer";
}

// Writes text typed into a bound element back into the copy.
export function withBoundText(copy: CopyInput, bind: Bind, text: string) {
  const point = pointOf(bind);
  if (!point) return { ...copy, [bind]: text };
  const points = [0, 1, 2].map(
    (i) => copy.points[i] ?? { title: "", text: "" },
  );
  points[point.index] = { ...points[point.index]!, [point.key]: text };
  return { ...copy, points: points.filter((item) => item.title || item.text) };
}
