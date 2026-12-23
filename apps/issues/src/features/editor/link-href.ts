// The href of the link under a pointer event, when the link sits inside the editor root.
export function linkAt(target: EventTarget | null, root: Element) {
  if (!(target instanceof Element)) return null;
  const anchor = target.closest("a[href]");
  if (!anchor || !root.contains(anchor)) return null;
  const href = anchor.getAttribute("href") ?? "";
  return href ? { anchor, href } : null;
}

// Turns what a person types into a link target: "figma.com/x" becomes "https://figma.com/x".
export function normalizeHref(input: string) {
  const href = input.trim();
  if (!href) return "";
  if (
    /^[a-z][a-z0-9+.-]*:/i.test(href) ||
    href.startsWith("/") ||
    href.startsWith("#")
  )
    return href;
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(href)) return `mailto:${href}`;
  return `https://${href}`;
}
