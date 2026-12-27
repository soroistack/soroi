// Soroi Analytics: page views from the browser. On a server it does nothing, so SSR code may import it.
import type { Product } from "../shared.js";
import { appUrl, cleanAddresses, DEFAULT_DOMAIN } from "../shared.js";

export type AnalyticsOptions = {
  // A site id of the key's workspace. Without it, views go to the key's own site.
  site?: string;
  // The Analytics app, e.g. https://analytics.example.com for a self-hosted Soroi.
  url?: string;
  // Count views on localhost too. Off by default, so local work does not count.
  local?: boolean;
};

export type AnalyticsInit = AnalyticsOptions & {
  // The public key (pk_...). Leave it out to send with a site id alone, like the script tag.
  publicKey?: string;
};

export type AnalyticsApi = {
  // Counts a view of the current page. Navigation in a single-page app counts by itself.
  pageview: () => void;
};

type State = {
  endpoint: string;
  site?: string;
  key?: string;
  local: boolean;
  last: string | null;
  first: boolean;
};

let state: State | null = null;

function send(current: State) {
  if (location.pathname === current.last) return;
  current.last = location.pathname;
  if (navigator.webdriver) return;
  const localHost = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (localHost && !current.local) return;
  const body = JSON.stringify({
    s: current.site,
    k: current.key,
    n: "pageview",
    u: cleanAddresses(location.href),
    r: current.first ? cleanAddresses(document.referrer) || null : null,
    e: current.first,
  });
  current.first = false;
  // sendBeacon posts text/plain, so there is no CORS preflight. It also survives a page unload.
  if (navigator.sendBeacon?.(current.endpoint, body)) return;
  void fetch(current.endpoint, { method: "POST", body, keepalive: true }).catch(
    () => undefined,
  );
}

export const analyticsApi: AnalyticsApi = {
  pageview: () => {
    if (state) send(state);
  },
};

export function init(options: AnalyticsInit): AnalyticsApi {
  if (typeof window === "undefined") return analyticsApi;
  const key = options.publicKey?.trim();
  if (key?.startsWith("sk_")) {
    console.warn(
      "[soroi analytics] This is the secret key. Browser code must use the public key (pk_...). Analytics sends nothing.",
    );
    return analyticsApi;
  }
  if (!key && !options.site) {
    console.warn("[soroi analytics] No public key and no site id. Analytics sends nothing.");
    return analyticsApi;
  }
  const firstInit = state === null;
  const base = (options.url ?? appUrl("analytics", DEFAULT_DOMAIN)).replace(/\/+$/, "");
  state = {
    endpoint: `${base}/api/event`,
    site: options.site,
    key,
    local: options.local ?? false,
    last: state?.last ?? null,
    first: state?.first ?? true,
  };
  if (firstInit) {
    const pushState = history.pushState.bind(history);
    history.pushState = (...args: Parameters<History["pushState"]>) => {
      pushState(...args);
      analyticsApi.pageview();
    };
    window.addEventListener("popstate", () => analyticsApi.pageview());
  }
  analyticsApi.pageview();
  return analyticsApi;
}

// For createSoroi: use: [analytics()].
export function analytics(
  options: AnalyticsOptions = {},
): Product<"analytics", AnalyticsApi, "anywhere"> {
  return {
    name: "analytics",
    runs: "anywhere",
    setup: (setup) =>
      init({
        ...options,
        publicKey: setup.key,
        url: options.url ?? appUrl("analytics", setup.domain),
      }),
  };
}
