import { readFileSync } from "node:fs";
import { env } from "~/platform/env";
import { pinnedAddress } from "~/platform/pinned-address";

let roots: string | undefined | null = null;

// SSL_CERT_FILE replaces the trusted roots, like Go's TLS does, so a private CA works for the
// server's own https calls to GitHub, GitLab and the like.
function customRoots() {
  if (roots === null) {
    try {
      roots = env.SSL_CERT_FILE
        ? readFileSync(env.SSL_CERT_FILE, "utf8")
        : undefined;
    } catch {
      roots = undefined;
    }
  }
  return roots;
}

export async function pinnedFetch(
  rawUrl: string,
  init: BunFetchRequestInit = {},
) {
  const url = new URL(rawUrl);
  const address = await pinnedAddress(url.hostname);
  if (!address) return fetch(rawUrl, init);
  const headers = new Headers(init.headers);
  headers.set("host", url.host);
  const tls = { ...init.tls, serverName: url.hostname };
  url.hostname = address;
  return fetch(url, { ...init, headers, tls, keepalive: false });
}

export function outboundFetch(url: string, init: RequestInit = {}) {
  const ca = customRoots();
  return pinnedFetch(url, ca ? { ...init, tls: { ca } } : init);
}
