import type { RegistrarId } from "~/providers/registrar/capabilities";

// Porkbun sells neither of these. INWX is an accredited .ee registrar.
const INWX_ONLY = new Set(["ee", "fi"]);

export interface RegistrarCatalogs {
  // TLDs each registrar sells, from their price lists. Missing means "not loaded".
  porkbun?: ReadonlySet<string>;
  inwx?: ReadonlySet<string>;
}

// Picks the registrar for a TLD. .ee, .fi and TLDs only INWX sells go to INWX. Everything else,
// including TLDs both sell, goes to Porkbun. Null when neither sells it.
export function registrarFor(
  tld: string,
  catalogs: RegistrarCatalogs = {},
): RegistrarId | null {
  const name = tld.toLowerCase().replace(/^\./, "");
  if (INWX_ONLY.has(name)) return "inwx";
  if (!catalogs.porkbun || catalogs.porkbun.has(name)) return "porkbun";
  if (!catalogs.inwx || catalogs.inwx.has(name)) return "inwx";
  return null;
}
