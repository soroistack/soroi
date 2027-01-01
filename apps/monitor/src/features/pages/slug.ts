// The first path segments the app uses itself. A page with such a slug would never show.
const RESERVED = new Set([
  "api",
  "assets",
  "auth",
  "badge",
  "docs",
  "events",
  "favicon",
  "incidents",
  "login",
  "mcp",
  "monitors",
  "new",
  "pages",
  "projects",
  "sdk",
  "settings",
  "status",
]);

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

export function slugProblem(slug: string) {
  if (!SLUG_PATTERN.test(slug)) {
    return "Use 3 to 40 lower-case letters, digits and dashes. No dash at the start or end.";
  }
  if (RESERVED.has(slug)) return "This address is taken. Pick another one.";
  return null;
}

export function slugFrom(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}
