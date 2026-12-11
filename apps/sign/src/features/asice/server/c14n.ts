// A tiny XML writer whose output is already in Canonical XML 1.1 form: no whitespace between
// elements, no self-closing tags, sorted attributes and canonical escaping. So the signed parts of
// a signature can be hashed as written, after the namespace declarations of the root are added.

export type XmlNode = string | XmlElement;

export interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
}

export function el(
  name: string,
  attrs: Record<string, string> = {},
  children: XmlNode[] = [],
): XmlElement {
  return { name, attrs, children };
}

const escapeText = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r/g, "&#xD;");

const escapeAttr = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;")
    .replace(/\t/g, "&#x9;")
    .replace(/\n/g, "&#xA;")
    .replace(/\r/g, "&#xD;");

// C14N order: namespace declarations by prefix, then attributes. Our attributes have no prefix,
// so their order is by local name.
function sortedAttrs(attrs: Record<string, string>) {
  const names = Object.keys(attrs);
  const ns = names.filter((name) => name.startsWith("xmlns")).sort();
  const plain = names.filter((name) => !name.startsWith("xmlns")).sort();
  return [...ns, ...plain]
    .map((name) => ` ${name}="${escapeAttr(attrs[name]!)}"`)
    .join("");
}

export function serialize(node: XmlNode): string {
  if (typeof node === "string") return escapeText(node);
  return `<${node.name}${sortedAttrs(node.attrs)}>${node.children.map(serialize).join("")}</${node.name}>`;
}

/**
 * The canonical form of `node` as a subtree of a document whose root declares `rootNs`.
 * Inclusive C14N puts every namespace in scope on the first element of the subset.
 */
export function canonicalSubtree(
  node: XmlElement,
  rootNs: Record<string, string>,
) {
  return serialize({ ...node, attrs: { ...rootNs, ...node.attrs } });
}
