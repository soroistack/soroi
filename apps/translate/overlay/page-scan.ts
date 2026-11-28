export interface MarkedText {
  keys: string[];
  // Where the text lives, so a save can update the page in place.
  target:
    | { kind: "text"; node: Text }
    | { kind: "placeholder"; element: HTMLElement };
}

export const MARK_ATTRIBUTE = "data-copydeck-text";

const SKIP = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEXTAREA",
  "TEMPLATE",
  "SVG",
]);

export function clearMarks() {
  for (const element of document.querySelectorAll(`[${MARK_ATTRIBUTE}]`)) {
    element.removeAttribute(MARK_ATTRIBUTE);
  }
}

// Marks every element whose text came from a key. Apps can also tag an element with data-copydeck-key.
export function scanPage(
  host: Element,
  match: (text: string) => string[],
  marks: WeakMap<Element, MarkedText>,
) {
  clearMarks();
  let count = 0;

  function mark(element: Element, entry: MarkedText) {
    if (host.contains(element)) return;
    element.setAttribute(MARK_ATTRIBUTE, entry.keys.join(" "));
    marks.set(element, entry);
    count += 1;
  }

  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent || SKIP.has(parent.tagName.toUpperCase()))
          return NodeFilter.FILTER_REJECT;
        if (parent.isContentEditable || host.contains(parent))
          return NodeFilter.FILTER_REJECT;
        return node.nodeValue?.trim()
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      },
    },
  );
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    const parent = text.parentElement;
    if (!parent) continue;
    const tagged = parent.closest<HTMLElement>("[data-copydeck-key]")?.dataset
      .copydeckKey;
    const keys = tagged ? [tagged] : match(text.nodeValue ?? "");
    if (keys.length > 0)
      mark(parent, { keys, target: { kind: "text", node: text } });
  }

  for (const element of document.querySelectorAll<HTMLElement>(
    "[placeholder]",
  )) {
    const keys = match(element.getAttribute("placeholder") ?? "");
    if (keys.length > 0)
      mark(element, { keys, target: { kind: "placeholder", element } });
  }
  return count;
}

// Puts a saved text into the page, keeping the spaces around it.
export function applyText(entry: MarkedText, text: string) {
  if (entry.target.kind === "placeholder") {
    entry.target.element.setAttribute("placeholder", text);
    return;
  }
  const node = entry.target.node;
  const current = node.nodeValue ?? "";
  const lead = /^\s*/.exec(current)?.[0] ?? "";
  const trail = /\s*$/.exec(current)?.[0] ?? "";
  node.nodeValue = `${lead}${text}${trail}`;
}
