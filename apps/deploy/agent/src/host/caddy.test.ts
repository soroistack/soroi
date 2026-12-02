import { describe, expect, it } from "vitest";
import {
  CADDY_LAST_GOOD_PATH,
  CADDY_NEXT_PATH,
  HOST_STATE_PATH,
  LOCAL_SITES_PATH,
} from "~/features/apps/engine/host-runtime";

import type { HostState } from "./host-state";
import { applyRoutes, reloadCaddy, removeApp, stopApp } from "./app-lifecycle";
import { applyCaddyConfig, renderCaddyConfig } from "./caddy";
import { createLock } from "./host-state";
import { createHostTestContext } from "./host-test-context";
import { readLocalSites } from "./local-sites";

const STATE: HostState = {
  routes: [
    { domain: "shop.example.com", appSlug: "shop", port: 8080 },
    { domain: "www.example.com", appSlug: "web", port: 3000 },
    { domain: "example.com", appSlug: "web", port: 3000 },
    { domain: "blog.example.org", appSlug: "blog", port: 80 },
  ],
  apps: {
    web: { container: "web-1", image: "dokkr/web:1", address: "172.18.0.2" },
    shop: { container: "shop-1", image: "dokkr/shop:1", address: "172.18.0.3" },
  },
  startCommands: {},
};

describe("Caddy config", () => {
  it("routes many apps and domains on one host, with HTTPS and a redirect from HTTP", () => {
    const config = renderCaddyConfig(STATE);
    expect(config.admin).toEqual({ listen: "localhost:2019" });
    const https = config.apps.http.servers.dokkr_https;
    expect(https.listen).toEqual([":443"]);
    expect(https.routes.map((route) => route.match[0]?.host)).toEqual([
      ["blog.example.org"],
      ["example.com"],
      ["shop.example.com"],
      ["www.example.com"],
    ]);
    expect(https.routes[1]?.handle).toEqual([
      expect.objectContaining({ handler: "encode" }),
      { handler: "reverse_proxy", upstreams: [{ dial: "172.18.0.2:3000" }] },
    ]);
    expect(https.routes[2]?.handle).toEqual([
      expect.objectContaining({ handler: "encode" }),
      { handler: "reverse_proxy", upstreams: [{ dial: "172.18.0.3:8080" }] },
    ]);
    expect(https.routes[3]?.handle).toEqual([
      {
        handler: "static_response",
        status_code: 301,
        headers: { Location: ["https://example.com{http.request.uri}"] },
      },
    ]);
    // blog has a route but no container yet: 503, and Caddy still gets its certificate.
    expect(https.routes[0]?.handle[0]).toMatchObject({
      handler: "static_response",
      status_code: 503,
    });
    const http = config.apps.http.servers.dokkr_http;
    expect(http.listen).toEqual([":80"]);
    expect(http.routes).toEqual([
      {
        match: [
          {
            host: [
              "blog.example.org",
              "example.com",
              "shop.example.com",
              "www.example.com",
            ],
          },
        ],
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
    ]);
  });

  it("refuses bad domains and a domain routed twice", () => {
    for (const domain of [
      "exa mple.com",
      "example.com\n}",
      "-x.com",
      "localhost",
      "a..com",
    ]) {
      expect(() =>
        renderCaddyConfig({
          ...STATE,
          routes: [{ domain, appSlug: "web", port: 3000 }],
        }),
      ).toThrow(/not a valid domain/);
    }
    expect(() =>
      renderCaddyConfig({
        ...STATE,
        routes: [
          { domain: "a.example.com", appSlug: "web", port: 3000 },
          { domain: "a.example.com", appSlug: "shop", port: 8080 },
        ],
      }),
    ).toThrow(/routed twice/);
  });

  it("validates, reloads and keeps the config as the last good one", async () => {
    const host = createHostTestContext();
    await applyCaddyConfig(host.ctx, STATE);
    expect(host.lines()).toEqual([
      `caddy validate --config ${CADDY_NEXT_PATH}`,
      `caddy reload --config ${CADDY_NEXT_PATH} --address localhost:2019 --force`,
    ]);
    expect(host.files.get(CADDY_LAST_GOOD_PATH)).toBe(
      host.files.get(CADDY_NEXT_PATH),
    );
  });

  it("keeps and reloads the last good config when Caddy refuses the new one", async () => {
    const host = createHostTestContext({
      files: { [CADDY_LAST_GOOD_PATH]: '{"last":"good"}' },
      respond: (call) =>
        call.args[0] === "validate"
          ? { code: 1, stderr: "adapting config: invalid" }
          : undefined,
    });
    await expect(applyCaddyConfig(host.ctx, STATE)).rejects.toThrow(
      /last good config stays.*invalid/,
    );
    expect(host.lines()).toEqual([
      `caddy validate --config ${CADDY_NEXT_PATH}`,
      `caddy reload --config ${CADDY_LAST_GOOD_PATH} --address localhost:2019 --force`,
    ]);
    expect(host.files.get(CADDY_LAST_GOOD_PATH)).toBe('{"last":"good"}');
  });
});

describe("local sites", () => {
  const DOKKR = { domain: "dokkr.example.com", upstream: "127.0.0.1:3009" };

  it("serves a local site before the apps, compressed and behind the HTTP redirect", () => {
    const config = renderCaddyConfig(STATE, [DOKKR]);
    const https = config.apps.http.servers.dokkr_https;
    expect(https.routes[0]).toEqual({
      match: [{ host: ["dokkr.example.com"] }],
      handle: [
        expect.objectContaining({ handler: "encode" }),
        { handler: "reverse_proxy", upstreams: [{ dial: "127.0.0.1:3009" }] },
      ],
      terminal: true,
    });
    expect(https.routes).toHaveLength(STATE.routes.length + 1);
    expect(
      config.apps.http.servers.dokkr_http.routes[0]?.match[0]?.host,
    ).toContain("dokkr.example.com");
  });

  it("redirects www only to its own app's bare domain", () => {
    const config = renderCaddyConfig({
      ...STATE,
      routes: [
        { domain: "example.com", appSlug: "web", port: 3000 },
        { domain: "www.example.com", appSlug: "shop", port: 8080 },
        { domain: "www.shop.example.org", appSlug: "shop", port: 8080 },
      ],
    });
    const handlers = config.apps.http.servers.dokkr_https.routes.map((route) =>
      route.handle.at(-1),
    );
    expect(handlers).toEqual([
      { handler: "reverse_proxy", upstreams: [{ dial: "172.18.0.2:3000" }] },
      { handler: "reverse_proxy", upstreams: [{ dial: "172.18.0.3:8080" }] },
      { handler: "reverse_proxy", upstreams: [{ dial: "172.18.0.3:8080" }] },
    ]);
  });

  it("redirects a local site's www to its bare domain on the same upstream", () => {
    const config = renderCaddyConfig(
      { routes: [], apps: {}, startCommands: {} },
      [
        { domain: "shop.ee", upstream: "127.0.0.1:3003" },
        { domain: "www.shop.ee", upstream: "127.0.0.1:3003" },
      ],
    );
    expect(config.apps.http.servers.dokkr_https.routes[1]).toEqual({
      match: [{ host: ["www.shop.ee"] }],
      handle: [
        {
          handler: "static_response",
          status_code: 301,
          headers: { Location: ["https://shop.ee{http.request.uri}"] },
        },
      ],
      terminal: true,
    });
  });

  it("serves a local site on a server with no apps", () => {
    const config = renderCaddyConfig(
      { routes: [], apps: {}, startCommands: {} },
      [DOKKR],
    );
    expect(config.apps.http.servers.dokkr_https.routes).toHaveLength(1);
    expect(config.apps.http.servers.dokkr_http.routes).toHaveLength(1);
  });

  it("refuses an app route that takes a local site's domain", () => {
    expect(() =>
      renderCaddyConfig(
        {
          ...STATE,
          routes: [{ domain: DOKKR.domain, appSlug: "web", port: 3000 }],
        },
        [DOKKR],
      ),
    ).toThrow(/routed twice/);
  });

  it("reads the owner's file and refuses an upstream on another host", async () => {
    const empty = createHostTestContext();
    expect(await readLocalSites(empty.ctx)).toEqual([]);
    const good = createHostTestContext({
      files: { [LOCAL_SITES_PATH]: JSON.stringify([DOKKR]) },
    });
    expect(await readLocalSites(good.ctx)).toEqual([DOKKR]);
    for (const upstream of ["10.0.0.5:3009", "evil.com:80", "127.0.0.1"]) {
      const bad = createHostTestContext({
        files: {
          [LOCAL_SITES_PATH]: JSON.stringify([{ ...DOKKR, upstream }]),
        },
      });
      await expect(readLocalSites(bad.ctx)).rejects.toThrow(/not valid/);
    }
  });

  it("loads Caddy with the local site when the agent starts", async () => {
    const host = createHostTestContext({
      files: { [LOCAL_SITES_PATH]: JSON.stringify([DOKKR]) },
    });
    await reloadCaddy({ ctx: host.ctx, lock: createLock() });
    expect(host.lines()).toEqual([
      `caddy validate --config ${CADDY_NEXT_PATH}`,
      `caddy reload --config ${CADDY_NEXT_PATH} --address localhost:2019 --force`,
    ]);
    expect(host.files.get(CADDY_LAST_GOOD_PATH)).toContain("dokkr.example.com");
  });
});

describe("route and app commands", () => {
  function hostWithState() {
    return createHostTestContext({
      files: { [HOST_STATE_PATH]: JSON.stringify(STATE) },
      respond: (call) => {
        if (call.args[0] === "ps") return { stdout: "web-1\nweb-old\n" };
        if (call.args[0] === "image" && call.args[1] === "ls") {
          return { stdout: "dokkr/web:1\ndokkr/web:0\n" };
        }
        return undefined;
      },
    });
  }

  it("saves routes only after Caddy loaded them", async () => {
    const host = hostWithState();
    await applyRoutes(host.runtime, [
      { domain: "new.example.com", appSlug: "web", port: 3000 },
    ]);
    const saved = JSON.parse(
      host.files.get(HOST_STATE_PATH) ?? "{}",
    ) as HostState;
    expect(saved.routes).toEqual([
      { domain: "new.example.com", appSlug: "web", port: 3000 },
    ]);

    const failing = createHostTestContext({
      files: { [HOST_STATE_PATH]: JSON.stringify(STATE) },
      respond: (call) => (call.args[0] === "reload" ? { code: 1 } : undefined),
    });
    await expect(
      applyRoutes(failing.runtime, [
        { domain: "new.example.com", appSlug: "web", port: 3000 },
      ]),
    ).rejects.toThrow(/Caddy refused/);
    expect(failing.files.get(HOST_STATE_PATH)).toBe(JSON.stringify(STATE));
  });

  it("removes an app's routes, containers, network and images", async () => {
    const host = hostWithState();
    await removeApp(host.runtime, "web");
    const saved = JSON.parse(
      host.files.get(HOST_STATE_PATH) ?? "{}",
    ) as HostState;
    expect(saved.routes.map((route) => route.appSlug)).toEqual([
      "shop",
      "blog",
    ]);
    expect(saved.apps.web).toBeUndefined();
    expect(host.lines().slice(2)).toEqual([
      "docker ps --all --filter label=dokkr.app=web --format {{.Names}}",
      "docker rm --force web-1",
      "docker rm --force web-old",
      "docker network inspect dokkr-app-web",
      "docker network disconnect --force dokkr-app-web dokkr-postgres",
      "docker network rm dokkr-app-web",
      "docker image ls --filter reference=dokkr/web --format {{.Repository}}:{{.Tag}}",
      "docker image rm --force dokkr/web:1 dokkr/web:0",
    ]);
  });

  it("points Caddy at a 503 before it stops an app", async () => {
    const host = hostWithState();
    await stopApp(host.runtime, "web");
    expect(host.lines().at(-1)).toBe("docker stop --time 30 web-1");
    expect(host.files.get(CADDY_LAST_GOOD_PATH)).not.toContain("172.18.0.2");
  });

  it("compresses text responses but never event streams", () => {
    const config = renderCaddyConfig({
      routes: [{ domain: "app.example.com", appSlug: "app", port: 3000 }],
      apps: {
        app: {
          container: "app-1",
          image: "dokkr/app:1",
          address: "172.18.0.2",
        },
      },
      startCommands: {},
    });
    const https = config.apps.http.servers.dokkr_https;
    const encode = https.routes[0]?.handle[0] as {
      handler: string;
      encodings: Record<string, unknown>;
      match: { headers: { "Content-Type": string[] } };
    };

    expect(encode.handler).toBe("encode");
    expect(Object.keys(encode.encodings)).toEqual(["zstd", "gzip"]);
    const types = encode.match.headers["Content-Type"];
    expect(types).toContain("application/javascript*");
    expect(types).toContain("text/css*");
    expect(types.some((type) => type.startsWith("text/event-stream"))).toBe(
      false,
    );
    expect(types).not.toContain("text/*");
  });
});
