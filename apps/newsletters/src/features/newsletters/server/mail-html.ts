import { TRPCError } from "@trpc/server";
import { DomUtils, ElementType, parseDocument } from "htmlparser2";
import {
  POSTAL_ADDRESS,
  UNSUBSCRIBE_URL,
} from "~/features/newsletters/placeholders";

type Root = ReturnType<typeof parseDocument>;
type Node = Root["children"][number];
type Element = Extract<Node, { attribs: Record<string, string> }>;

export const MAX_MAIL_BYTES = 100_000;
const MARK = "data-text";
const KEEP_SOURCE = { decodeEntities: false };

const INLINE = new Set(
  "a abbr b big br code em font i s small span strike strong sub sup u wbr".split(
    " ",
  ),
);
const BANNED = new Set(
  "applet audio base button dialog embed form frame frameset iframe input link object script select svg textarea video".split(
    " ",
  ),
);
const WITHOUT_TEXT = new Set(["head", "script", "style", "title"]);
const LINK_ATTRIBUTES = ["href", "src", "background"];
const INVISIBLE =
  /&(nbsp|zwnj|zwj|shy|#160|#173|#847|#8199|#8203|#65279);|\s/gi;

const isElement = (node: Node): node is Element => "attribs" in node;
const elementsOf = (root: Root) =>
  DomUtils.getElementsByTagName("*", root, true) as Element[];
const hasText = (node: Node) =>
  DomUtils.textContent(node).replace(INVISIBLE, "") !== "";

function canLinkTo(name: string, value: string) {
  return (
    /^https:\/\//i.test(value) ||
    (name === "href" &&
      (/^(mailto|tel):/i.test(value) ||
        value.startsWith("#") ||
        value === UNSUBSCRIBE_URL))
  );
}

function problemsOf(root: Root, html: string) {
  const problems = new Set<string>();
  const size = Buffer.byteLength(html);
  if (size > MAX_MAIL_BYTES)
    problems.add(
      `The mail is ${Math.ceil(size / 1000)} KB. Gmail cuts a mail off after 100 KB.`,
    );
  const elements = elementsOf(root);
  if (
    !/^\s*<!doctype html/i.test(html) ||
    !elements.some((item) => item.name === "body")
  )
    problems.add("Give a whole document, from <!doctype html> to </html>.");
  for (const { name, attribs } of elements) {
    if (BANNED.has(name))
      problems.add(`Remove <${name}>. Mail apps do not show it.`);
    if (name === "meta" && "http-equiv" in attribs && "content" in attribs) {
      if (/refresh/i.test(attribs["http-equiv"]!))
        problems.add("Remove the meta refresh.");
    }
    if (name === "img" && !("alt" in attribs))
      problems.add("Every <img> needs an alt text.");
    for (const attribute of Object.keys(attribs)) {
      if (attribute.startsWith("on"))
        problems.add(`Remove ${attribute}. A mail cannot run code.`);
    }
    for (const attribute of LINK_ATTRIBUTES) {
      const value = attribs[attribute]?.trim();
      if (value !== undefined && !canLinkTo(attribute, value))
        problems.add(
          `${attribute}="${value.slice(0, 80)}" in <${name}> must start with https://.`,
        );
    }
  }
  if (
    !elements.some(
      (item) =>
        item.name === "a" &&
        item.attribs.href?.trim() === UNSUBSCRIBE_URL &&
        hasText(item),
    )
  )
    problems.add(
      `The mail needs its unsubscribe link: <a href="${UNSUBSCRIBE_URL}">Unsubscribe</a>.`,
    );
  if (!DomUtils.textContent(root).includes(POSTAL_ADDRESS))
    problems.add(`The footer needs ${POSTAL_ADDRESS}.`);
  for (const [placeholder] of html.matchAll(/\{\{[^{}]*\}\}/g)) {
    if (placeholder !== POSTAL_ADDRESS && placeholder !== UNSUBSCRIBE_URL)
      problems.add(
        `There is no ${placeholder}. Everybody gets the same words.`,
      );
  }
  if (
    elements.some((item) =>
      Object.values(item.attribs).some((value) =>
        value.includes(POSTAL_ADDRESS),
      ),
    )
  )
    problems.add(`${POSTAL_ADDRESS} can only be in the text.`);
  return [...problems];
}

function refuseProblems(root: Root, html: string) {
  const problems = problemsOf(root, html);
  if (problems.length)
    throw new TRPCError({ code: "BAD_REQUEST", message: problems.join("\n") });
}

const isInlineOnly = (node: Element): boolean =>
  node.children.every(
    (child) =>
      !isElement(child) || (INLINE.has(child.name) && isInlineOnly(child)),
  );

function innermost(node: Element): Element {
  const inside = node.children.filter(
    (child) =>
      isElement(child) || (child.type === ElementType.Text && hasText(child)),
  );
  const [only] = inside;
  return inside.length === 1 && only && isElement(only)
    ? innermost(only)
    : node;
}

function markTexts(root: Root) {
  let count = 0;
  const visit = (node: Root | Element) => {
    if (isElement(node)) {
      if (WITHOUT_TEXT.has(node.name)) return;
      if (isInlineOnly(node)) {
        if (hasText(node)) innermost(node).attribs[MARK] = String(count++);
        return;
      }
    }
    node.children = node.children.map((child) => {
      if (isElement(child)) visit(child);
      if (child.type !== ElementType.Text || !hasText(child)) return child;
      const [span] = parseDocument(`<span ${MARK}="${count++}"></span>`)
        .children as Element[];
      span!.children = [child];
      return span!;
    });
  };
  visit(root);
}

export const withoutMarks = (html: string) =>
  html.replaceAll(/ data-text="\d+"/g, "");

export function prepareMail(source: string) {
  const html = withoutMarks(source.trim());
  const root = parseDocument(html, KEEP_SOURCE);
  refuseProblems(root, html);
  markTexts(root);
  return DomUtils.getOuterHTML(root, KEEP_SOURCE);
}

export function changeTexts(html: string, texts: Record<string, string>) {
  const root = parseDocument(html, KEEP_SOURCE);
  const marked = elementsOf(root).filter((item) => MARK in item.attribs);
  for (const [mark, words] of Object.entries(texts)) {
    const element = marked.find((item) => item.attribs[MARK] === mark);
    const inside = parseDocument(withoutMarks(words), KEEP_SOURCE);
    if (!element || elementsOf(inside).some((item) => !INLINE.has(item.name)))
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Only the words of this text can change.",
      });
    element.children = inside.children;
  }
  const changed = DomUtils.getOuterHTML(root, KEEP_SOURCE);
  if (problemsOf(root, changed).length)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Keep the unsubscribe link and the postal address in the mail.",
    });
  return changed;
}

const escapeHtml = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export function mailFor(
  html: string,
  values: {
    previewText: string;
    postalAddress: string;
    unsubscribeUrl: string;
  },
) {
  const previewLine = values.previewText.trim()
    ? `<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(values.previewText)}</div>`
    : "";
  return withoutMarks(html)
    .replace(/<body[^>]*>/i, (body) => body + previewLine)
    .replaceAll(UNSUBSCRIBE_URL, () => escapeHtml(values.unsubscribeUrl))
    .replaceAll(POSTAL_ADDRESS, () => escapeHtml(values.postalAddress));
}
