// Just enough XML for .xlsx and .ods files, the same in the browser and in tests. Names lose their
// namespace prefix, so `table:table-cell` reads as `table-cell` and `r:id` as `id`.

export type XmlNode = {
  name: string;
  attrs: Record<string, string>;
  children: (XmlNode | string)[];
};

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function decode(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, ref: string) => {
    if (ref[0] !== "#") return ENTITIES[ref] ?? whole;
    const code =
      ref[1] === "x" || ref[1] === "X"
        ? parseInt(ref.slice(2), 16)
        : parseInt(ref.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
  });
}

function local(name: string) {
  const at = name.indexOf(":");
  return at < 0 ? name : name.slice(at + 1);
}

// The `>` that closes a tag. Attribute values may hold `>`, as in an .ods formula.
function tagEnd(xml: string, open: number) {
  let quote = "";
  for (let i = open + 1; i < xml.length; i++) {
    const c = xml[i]!;
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === ">") return i;
  }
  return -1;
}

export function parseXml(xml: string): XmlNode {
  const root: XmlNode = { name: "#root", attrs: {}, children: [] };
  const stack = [root];
  let at = 0;
  while (at < xml.length) {
    const open = xml.indexOf("<", at);
    const top = stack[stack.length - 1]!;
    if (open < 0) break;
    if (open > at) top.children.push(decode(xml.slice(at, open)));
    if (xml.startsWith("<!--", open)) {
      at = xml.indexOf("-->", open) + 3;
    } else if (xml.startsWith("<![CDATA[", open)) {
      const end = xml.indexOf("]]>", open);
      top.children.push(xml.slice(open + 9, end));
      at = end + 3;
    } else if (xml[open + 1] === "?" || xml[open + 1] === "!") {
      at = xml.indexOf(">", open) + 1;
    } else if (xml[open + 1] === "/") {
      stack.pop();
      at = xml.indexOf(">", open) + 1;
    } else {
      const end = tagEnd(xml, open);
      if (end < 0) throw new Error("The XML ends inside a tag.");
      const self = xml[end - 1] === "/";
      const body = xml.slice(open + 1, self ? end - 1 : end);
      const name = body.match(/^[^\s/>]+/)?.[0] ?? "";
      const attrs: Record<string, string> = {};
      for (const m of body
        .slice(name.length)
        .matchAll(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g))
        attrs[local(m[1]!)] = decode(m[3] ?? m[4] ?? "");
      const node: XmlNode = { name: local(name), attrs, children: [] };
      top.children.push(node);
      if (!self) stack.push(node);
      at = end + 1;
    }
    if (at <= open) break;
  }
  const first = root.children.find((c) => typeof c !== "string");
  if (!first || typeof first === "string") throw new Error("No XML here.");
  return first;
}

export function kids(node: XmlNode, name: string) {
  return node.children.filter(
    (c): c is XmlNode => typeof c !== "string" && c.name === name,
  );
}

export function kid(node: XmlNode, name: string): XmlNode | undefined {
  return kids(node, name)[0];
}

export function* descendants(node: XmlNode): Generator<XmlNode> {
  for (const c of node.children) {
    if (typeof c === "string") continue;
    yield c;
    yield* descendants(c);
  }
}

export function textOf(node: XmlNode): string {
  return node.children
    .map((c) => (typeof c === "string" ? c : textOf(c)))
    .join("");
}

export function escapeXml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("\n", "&#10;")
    .replaceAll("\t", "&#9;")
    .split("")
    .filter((c) => c >= " " || c === "\r")
    .join("");
}
