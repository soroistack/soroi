import type { SuiteAppId } from "@soroi/suite";
import { useState } from "react";
import { splitPinnedApps, suiteLinks } from "@soroi/suite";

// The Soroi apps for a menu or a ⌘K palette. While `folded`, `links` has only the pinned apps, and
// the list shows a "More apps" entry that calls `setExpanded(true)`. A search looks in every app.
export function useAppList(
  current: SuiteAppId,
  domain: string,
  pinnedApps: SuiteAppId[],
  searching = false,
) {
  const [expanded, setExpanded] = useState(false);
  const { pinned, more } = splitPinnedApps(
    suiteLinks(current, domain),
    pinnedApps,
  );
  const folded = more.length > 0 && !expanded && !searching;
  return {
    links: folded ? pinned : [...pinned, ...more],
    folded,
    setExpanded,
  };
}
