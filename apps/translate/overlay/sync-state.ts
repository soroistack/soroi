import type { OverlayKey } from "./match-texts";

// The stale languages after a save, without asking the server again. Mirrors findStaleLocales:
// replacing an existing text makes the other filled languages stale. Filling an empty text,
// or updating one that was stale itself, does not.
export function staleAfterSave(
  entry: Pick<OverlayKey, "values" | "stale">,
  saved: Record<string, string>,
) {
  const replaced = Object.keys(saved).filter((locale) => {
    const before = entry.values[locale] ?? "";
    const after = saved[locale] ?? "";
    return (
      before !== "" &&
      after !== "" &&
      before !== after &&
      !entry.stale?.[locale]
    );
  });
  const stale: Record<string, string[]> = { ...entry.stale };
  for (const locale of Object.keys(saved)) delete stale[locale];
  if (replaced.length === 0) return stale;
  for (const [locale, value] of Object.entries(entry.values)) {
    if (locale in saved || value === "") continue;
    stale[locale] = [
      ...new Set([...(stale[locale] ?? []), ...replaced]),
    ].sort();
  }
  return stale;
}
