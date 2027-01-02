import type { ReferenceTarget } from "~/features/reference/reference-base";

export function siteAddress(to: ReferenceTarget) {
  if (to.page === "overview") return "#/";
  if (to.page === "endpoint") return `#/${to.slug}`;
  return `#/guides/${encodeURIComponent(to.id)}`;
}

export function targetOf(address: string): ReferenceTarget {
  const [first = "", second] = address.replace(/^#?\/?/, "").split("/");
  if (first === "guides" && second)
    return { page: "guide", id: decodeURIComponent(second) };
  return first
    ? { page: "endpoint", slug: decodeURIComponent(first) }
    : { page: "overview" };
}
