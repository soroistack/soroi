import type { Route } from "~/features/apps/host-protocol";
import {
  CADDY_ADMIN_ADDRESS,
  CADDY_LAST_GOOD_PATH,
  CADDY_NEXT_PATH,
} from "~/features/apps/engine/host-runtime";

import type { HostContext } from "./host-context";
import type { HostState } from "./host-state";
import type { LocalSite } from "./local-sites";
import { runChecked } from "../run-process";
import { readLocalSites } from "./local-sites";

const DOMAIN =
  /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;

export function isValidDomain(domain: string) {
  return DOMAIN.test(domain);
}

// Refuses a route set Caddy must never see: bad host names or one domain sent to two apps.
export function checkRoutes(routes: Route[]) {
  const seen = new Set<string>();
  for (const route of routes) {
    if (!isValidDomain(route.domain)) {
      throw new Error(`"${route.domain.slice(0, 80)}" is not a valid domain.`);
    }
    if (seen.has(route.domain)) {
      throw new Error(`${route.domain} is routed twice.`);
    }
    seen.add(route.domain);
  }
}

// Compresses text responses: HTML, CSS, JS, JSON and SVG. Without it, a page's scripts go out
// at full size, which is slow on mobile networks. Event streams stay uncompressed, because a
// compressor can hold events back until its buffer fills.
const COMPRESS = {
  handler: "encode",
  encodings: { zstd: {}, gzip: {} },
  prefer: ["zstd", "gzip"],
  minimum_length: 512,
  match: {
    headers: {
      "Content-Type": [
        "text/html*",
        "text/css*",
        "text/plain*",
        "text/javascript*",
        "text/xml*",
        "application/javascript*",
        "application/json*",
        "application/xml*",
        "application/manifest+json*",
        "application/wasm*",
        "image/svg+xml*",
      ],
    },
  },
};

// www.example.com answers with a permanent redirect to example.com when example.com goes to the
// same place. Search engines then index one name, and old www links keep working.
function wwwApex<T extends { domain: string }>(
  domain: string,
  all: T[],
  samePlace: (other: T) => boolean,
) {
  if (!domain.startsWith("www.")) return null;
  const apex = domain.slice(4);
  return all.some((other) => other.domain === apex && samePlace(other))
    ? apex
    : null;
}

function wwwRedirect(apex: string) {
  return {
    handler: "static_response",
    status_code: 301,
    headers: { Location: [`https://${apex}{http.request.uri}`] },
  };
}

// Caddy's JSON config. Caddy gets a certificate for every routed domain (automatic HTTPS).
// Port 80 redirects to HTTPS. An app with no running container answers 503, so its certificate
// is still issued before the first deploy finishes. Local sites come first and keep their domain:
// an app route for the same domain is refused.
export function renderCaddyConfig(
  state: HostState,
  localSites: LocalSite[] = [],
) {
  checkRoutes([
    ...localSites.map((site) => ({
      domain: site.domain,
      appSlug: "local",
      port: 0,
    })),
    ...state.routes,
  ]);
  const routes = [...state.routes].sort((a, b) =>
    a.domain.localeCompare(b.domain),
  );
  const localRoutes = localSites.map((site) => {
    const apex = wwwApex(
      site.domain,
      localSites,
      (other) => other.upstream === site.upstream,
    );
    return {
      match: [{ host: [site.domain] }],
      handle: apex
        ? [wwwRedirect(apex)]
        : [
            COMPRESS,
            { handler: "reverse_proxy", upstreams: [{ dial: site.upstream }] },
          ],
      terminal: true,
    };
  });
  const appRoutes = routes.map((route) => {
    const apex = wwwApex(
      route.domain,
      routes,
      (other) => other.appSlug === route.appSlug,
    );
    if (apex) {
      return {
        match: [{ host: [route.domain] }],
        handle: [wwwRedirect(apex)],
        terminal: true,
      };
    }
    const address = state.apps[route.appSlug]?.address ?? null;
    return {
      match: [{ host: [route.domain] }],
      handle: [
        address === null
          ? {
              handler: "static_response",
              status_code: 503,
              body: "This app is not running.",
            }
          : [
              COMPRESS,
              {
                handler: "reverse_proxy",
                upstreams: [{ dial: `${address}:${route.port}` }],
              },
            ],
      ].flat(),
      terminal: true,
    };
  });
  const domains = [
    ...localSites.map((site) => site.domain),
    ...routes.map((route) => route.domain),
  ];
  const redirect =
    domains.length === 0
      ? []
      : [
          {
            match: [{ host: domains }],
            handle: [
              {
                handler: "static_response",
                status_code: 308,
                headers: {
                  Location: ["https://{http.request.host}{http.request.uri}"],
                },
              },
            ],
            terminal: true,
          },
        ];
  return {
    admin: { listen: CADDY_ADMIN_ADDRESS },
    apps: {
      http: {
        servers: {
          orbit_https: {
            listen: [":443"],
            routes: [...localRoutes, ...appRoutes],
          },
          orbit_http: { listen: [":80"], routes: redirect },
        },
      },
    },
  };
}

// Validates the new config, then loads it through the admin API on localhost. Caddy swaps
// configs without dropping connections, and keeps the running config when a load fails.
// The last config that loaded is kept on disk and loaded again after any failure.
export async function applyCaddyConfig(
  ctx: Pick<HostContext, "run" | "files" | "log">,
  state: HostState,
) {
  const config = renderCaddyConfig(state, await readLocalSites(ctx));
  const content = `${JSON.stringify(config, null, 2)}\n`;
  await ctx.files.write(CADDY_NEXT_PATH, content, 0o600);
  try {
    await runChecked(ctx.run, "caddy", [
      "validate",
      "--config",
      CADDY_NEXT_PATH,
    ]);
    await runChecked(ctx.run, "caddy", [
      "reload",
      "--config",
      CADDY_NEXT_PATH,
      "--address",
      CADDY_ADMIN_ADDRESS,
      "--force",
    ]);
  } catch (error) {
    if ((await ctx.files.read(CADDY_LAST_GOOD_PATH)) !== null) {
      const restored = await ctx.run("caddy", [
        "reload",
        "--config",
        CADDY_LAST_GOOD_PATH,
        "--address",
        CADDY_ADMIN_ADDRESS,
        "--force",
      ]);
      if (restored.code !== 0)
        ctx.log("Could not reload the last good Caddy config");
    }
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Caddy refused the new config. The last good config stays. ${reason}`,
      { cause: error },
    );
  }
  await ctx.files.write(CADDY_LAST_GOOD_PATH, content, 0o600);
}
