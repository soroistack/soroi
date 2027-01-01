import { suiteOrigins } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const HERE = "https://here.invalid";

// `?next=` is a path on this site or a page of another Soroi app. Anything else is dropped,
// so a link cannot send a signed-in user to a foreign site.
export function safeNext(next: string | undefined): string | undefined {
  if (!next) return undefined;
  try {
    const url = new URL(next, HERE);
    if (url.origin === HERE && next.startsWith("/"))
      return `${url.pathname}${url.search}${url.hash}`;
    return suiteOrigins(SOROI_DOMAIN).includes(url.origin)
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}
