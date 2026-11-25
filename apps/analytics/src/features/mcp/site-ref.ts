import { normalizeDomain } from "~/features/sites/sites";

// Agents name an app by id, domain or name. Id and domain are exact; the name ignores case.
export function findSite<
  T extends { id: string; domain: string; name: string },
>(sites: T[], ref: string) {
  const wanted = ref.trim();
  const domain = normalizeDomain(wanted);
  return (
    sites.find((s) => s.id === wanted) ??
    sites.find((s) => s.domain === domain) ??
    sites.find((s) => s.name.toLowerCase() === wanted.toLowerCase()) ??
    null
  );
}
