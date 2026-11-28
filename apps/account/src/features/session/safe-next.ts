import { suiteOrigins } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// `?next=` is a path on this site or a page of another Soroi app. Anything else is dropped,
// so a link cannot send a signed-in user to a foreign site.
export function safeNext(next: string | undefined): string | undefined {
  if (!next) return undefined;
  if (next.startsWith("/") && !next.startsWith("//") && !next.includes("\\"))
    return next;
  try {
    const url = new URL(next);
    return suiteOrigins(SOROI_DOMAIN).includes(url.origin)
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}
