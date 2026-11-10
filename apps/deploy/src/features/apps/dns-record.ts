// Second-level labels under country TLDs that are public suffixes, e.g. example.co.uk.
const SECOND_LEVEL_SUFFIXES = new Set([
  "co",
  "com",
  "org",
  "net",
  "ac",
  "gov",
  "edu",
  "ltd",
  "plc",
]);

// The zone Orbit makes when the workspace has none for the domain: the registrable domain.
export function apexOf(domain: string) {
  const labels = domain.split(".");
  const tld = labels.at(-1) ?? "";
  const second = labels.at(-2) ?? "";
  const take =
    tld.length === 2 && SECOND_LEVEL_SUFFIXES.has(second) && labels.length >= 3
      ? 3
      : 2;
  return labels.slice(-take).join(".");
}

// "shop.example.com" in zone "example.com" is "shop". The zone's own name is "@".
export function recordNameIn(domain: string, zone: string) {
  return domain === zone ? "@" : domain.slice(0, -(zone.length + 1));
}
