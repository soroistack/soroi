import { describe, expect, it } from "vitest";
import {
  CADDY_LAST_GOOD_PATH,
  CADDY_NEXT_PATH,
  HOST_STATE_PATH,
} from "~/features/apps/engine/host-runtime";

import type { HostState } from "./host-state";
import { applyRoutes, removeApp, stopApp } from "./app-lifecycle";
import { applyCaddyConfig, renderCaddyConfig } from "./caddy";
import { createHostTestContext } from "./host-test-context";

const STATE: HostState = {
  routes: [
    { domain: "shop.example.com", appSlug: "shop", port: 8080 },
    { domain: "www.example.com", appSlug: "web", port: 3000 },
    { domain: "example.com", appSlug: "web", port: 3000 },
    { domain: "blog.example.org", appSlug: "blog", port: 80 },
  ],
  apps: {
    web: { container: "web-1", image: "orbit/web:1", address: "172.18.0.2" },
    shop: { container: "shop-1", image: "orbit/shop:1", address: "172.18.0.3" },
  },
  startCommands: {},
};

describe("Caddy config", () => {
  it("routes many apps and domains on one host, with HTTPS and a redirect from HTTP", () => {
    const config = renderCaddyConfig(STATE);
    expect(config.admin).toEqual({ listen: "localhost:2019" });
    const https = config.apps.http.servers.orbit_https;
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
    // blog has a route but no container yet: 503, and Caddy still gets its certificate.
    expect(https.routes[0]?.handle[0]).toMatchObject({
      handler: "static_response",
      status_code: 503,
    });
    const http = config.apps.http.servers.orbit_http;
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

describe("route and app commands", () => {
  function hostWithState() {
    return createHostTestContext({
      files: { [HOST_STATE_PATH]: JSON.stringify(STATE) },
      respond: (call) => {
        if (call.args[0] === "ps") return { stdout: "web-1\nweb-old\n" };
        if (call.args[0] === "image" && call.args[1] === "ls") {
          return { stdout: "orbit/web:1\norbit/web:0\n" };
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

  it("removes an app's routes, containers and images", async () => {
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
      "docker ps --all --filter label=orbit.app=web --format {{.Names}}",
      "docker rm --force web-1",
      "docker rm --force web-old",
      "docker image ls --filter reference=orbit/web --format {{.Repository}}:{{.Tag}}",
      "docker image rm --force orbit/web:1 orbit/web:0",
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
          image: "orbit/app:1",
          address: "172.18.0.2",
        },
      },
      startCommands: {},
    });
    const https = config.apps.http.servers.orbit_https;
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
