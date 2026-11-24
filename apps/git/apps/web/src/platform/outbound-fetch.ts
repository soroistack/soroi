import { readFileSync } from "node:fs";
import { env } from "~/platform/env";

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

export function outboundFetch(url: string, init: RequestInit = {}) {
  const ca = customRoots();
  return fetch(url, ca ? { ...init, tls: { ca } } : init);
}
