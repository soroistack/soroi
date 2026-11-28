import { describe, expect, it } from "vitest";

import { createHostTestContext } from "./host-test-context";
import {
  detectRuntimes,
  runtimesFromEnv,
  runtimesFromRailpackInfo,
} from "./runtime-versions";

describe("runtime versions", () => {
  it("reads official image env vars and drops values that are not versions", () => {
    expect(
      runtimesFromEnv([
        "PATH=/usr/local/bin",
        "NODE_VERSION=22.12.0",
        "CADDY_VERSION=v2.8.4",
        "PHP_VERSION=latest",
        "NGINX_VERSION",
      ]),
    ).toEqual([
      {
        tool: "node",
        version: "22.12.0",
        source: "image env NODE_VERSION",
        requested: null,
      },
      {
        tool: "caddy",
        version: "2.8.4",
        source: "image env CADDY_VERSION",
        requested: null,
      },
    ]);
  });

  it("reads Railpack's resolved packages with what it asked for", () => {
    const info = JSON.stringify({
      resolvedPackages: {
        node: {
          name: "node",
          requestedVersion: "22",
          resolvedVersion: "22.12.0",
          source: "package.json > engines > node",
        },
        pnpm: { name: "pnpm", requestedVersion: "9" },
      },
    });
    expect(runtimesFromRailpackInfo(info)).toEqual([
      {
        tool: "node",
        version: "22.12.0",
        source: "package.json > engines > node",
        requested: "22",
      },
    ]);
    expect(runtimesFromRailpackInfo("not json")).toEqual([]);
    expect(runtimesFromRailpackInfo(null)).toEqual([]);
  });

  it("prefers Railpack over the image env for the same tool", async () => {
    const host = createHostTestContext({
      files: {
        "/w/railpack-info.json": JSON.stringify({
          resolvedPackages: {
            node: {
              resolvedVersion: "22.12.0",
              requestedVersion: "22",
              source: ".nvmrc",
            },
          },
        }),
      },
      respond: (call) =>
        call.line.startsWith("docker image inspect")
          ? {
              stdout: JSON.stringify([
                "NODE_VERSION=22.11.0",
                "NGINX_VERSION=1.27.3",
              ]),
            }
          : undefined,
    });
    expect(
      await detectRuntimes(host.ctx, {
        image: "dokkr/web:1",
        railpackInfoPath: "/w/railpack-info.json",
      }),
    ).toEqual([
      { tool: "node", version: "22.12.0", source: ".nvmrc", requested: "22" },
      {
        tool: "nginx",
        version: "1.27.3",
        source: "image env NGINX_VERSION",
        requested: null,
      },
    ]);
  });
});
