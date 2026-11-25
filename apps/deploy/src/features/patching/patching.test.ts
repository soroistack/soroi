import type { HostFacts } from "~/features/apps/host-protocol";
import type {
  PatchEventView,
  PatchInventory,
  PatchServer,
} from "~/features/patching/patching";
import { describe, expect, it } from "vitest";
import {
  cardFix,
  planRuntimePatch,
  readyPatches,
  rebootUpdates,
  requestScope,
  ubuntuPackagesOf,
} from "~/features/patching/patching";

const NODE_LINES = [
  { name: "22", latest: "22.21.1" },
  { name: "20", latest: "20.19.6" },
];

function host(overrides: Partial<HostFacts> = {}): HostFacts {
  return {
    osId: "ubuntu",
    osVersion: "24.04",
    kernel: "6.8.0-49-generic",
    pendingSecurityUpdates: 0,
    rebootRequired: false,
    rebootPackages: [],
    packages: {
      openssl: "3.0.13-0ubuntu3.5",
      linux: "6.8.0-49.49",
      "docker-ce": "5:29.1.2-1~ubuntu.24.04~noble",
      caddy: "2.10.2",
    },
    upgrades: [],
    readAt: "2026-11-25T10:00:00.000Z",
    ...overrides,
  };
}

function server(overrides: Partial<PatchServer> = {}): PatchServer {
  return {
    id: "srv-1",
    appServerId: "as-1",
    name: "apps-1",
    host: host(),
    appNames: ["shop", "blog", "api"],
    ...overrides,
  };
}

function event(overrides: Partial<PatchEventView>): PatchEventView {
  return {
    id: "e1",
    kind: "os",
    mode: "automatic",
    status: "applied",
    appId: null,
    appServerId: "as-1",
    target: null,
    summary: "",
    at: "2026-11-24T04:10:00.000Z",
    packages: [],
    ...overrides,
  };
}

function inventory(overrides: Partial<PatchInventory> = {}): PatchInventory {
  return {
    servers: [server()],
    postgres: [],
    apps: [],
    events: [],
    ...overrides,
  };
}

const node = (version: string, requested: string | null) => ({
  tool: "node",
  version,
  source: requested ? "railpack default" : null,
  requested,
});

describe("requestScope", () => {
  it.each([
    ["22", "22"],
    ["22.x", "22"],
    ["^22.1.0", "22"],
    ["3.12", "3.12"],
    ["~3.12.4", "3.12"],
    ["22.12.0", null],
    [">=20", null],
    [null, null],
  ])("%s → %s", (requested, scope) => {
    expect(requestScope(requested)).toBe(scope);
  });
});

describe("planRuntimePatch", () => {
  it("rebuilds a Railpack app that asks for the release line", () => {
    expect(
      planRuntimePatch(node("22.12.0", "22"), "railpack", NODE_LINES),
    ).toEqual({ kind: "automatic", target: "22.21.1" });
  });

  it("leaves a pinned version, a Dockerfile and a pushed image to the app", () => {
    for (const [runtime, kind] of [
      [node("22.12.0", "22.12.0"), "railpack"],
      [node("22.12.0", ">=20"), "railpack"],
      [node("22.12.0", null), "dockerfile"],
      [node("22.12.0", null), "image"],
    ] as const) {
      expect(planRuntimePatch(runtime, kind, NODE_LINES)).toMatchObject({
        kind: "app",
        target: "22.21.1",
      });
    }
  });

  it("does nothing on the newest patch or an unknown line", () => {
    expect(
      planRuntimePatch(node("22.21.1", "22"), "railpack", NODE_LINES),
    ).toEqual({ kind: "current" });
    expect(
      planRuntimePatch(node("18.20.0", "18"), "railpack", NODE_LINES),
    ).toEqual({ kind: "unknown" });
  });
});

describe("cardFix", () => {
  const NODE_CARD = {
    watch: "Node.js",
    fix: "20.19.6, 22.21.1, 24.11.1",
    distro: [],
  };

  it("sorts each app into automatic, patched, not affected or the app's to fix", () => {
    const fix = cardFix(
      NODE_CARD,
      inventory({
        apps: [
          {
            id: "a1",
            name: "shop",
            serverName: "apps-1",
            buildKind: "railpack",
            runtimes: [node("22.12.0", "22")],
          },
          {
            id: "a2",
            name: "blog",
            serverName: "apps-1",
            buildKind: "railpack",
            runtimes: [node("22.12.0", "22.12.0")],
          },
          {
            id: "a3",
            name: "api",
            serverName: "apps-1",
            buildKind: "railpack",
            runtimes: [node("22.21.1", "22")],
          },
          {
            id: "a4",
            name: "docs",
            serverName: "apps-1",
            buildKind: "railpack",
            runtimes: [node("24.11.1", "24")],
          },
          {
            id: "a5",
            name: "php-site",
            serverName: "apps-1",
            buildKind: "railpack",
            runtimes: [{ ...node("8.3.1", "8.3"), tool: "php" }],
          },
        ],
        events: [
          event({
            kind: "runtime",
            appId: "a3",
            target: "node@22.21.1",
          }),
        ],
      }),
    );
    expect(fix.mode).toBe("app");
    const state = Object.fromEntries(
      fix.rows.map((row) => [row.subject.label, row.state]),
    );
    expect(state).toEqual({
      shop: "patching",
      blog: "app",
      api: "patched",
      docs: "not_affected",
    });
    expect(fix.rows.find((row) => row.subject.label === "api")?.at).toBe(
      "2026-11-24T04:10:00.000Z",
    );
  });

  it("hands a failed automatic build back to the app", () => {
    const fix = cardFix(
      NODE_CARD,
      inventory({
        apps: [
          {
            id: "a1",
            name: "shop",
            serverName: "apps-1",
            buildKind: "railpack",
            runtimes: [node("22.12.0", "22")],
          },
        ],
        events: [
          event({
            kind: "runtime",
            appId: "a1",
            status: "failed",
            target: "node@22.21.1",
          }),
        ],
      }),
    );
    expect(fix.rows[0]?.state).toBe("app");
    expect(fix.rows[0]?.text).toContain("deploy log");
  });

  it("offers a Postgres restart behind the fix, and shows one under way", () => {
    const card = { watch: "PostgreSQL", fix: "16.11, 17.7", distro: [] };
    const pg = {
      instanceId: "pg-1",
      appServerId: "as-1",
      serverId: "srv-1",
      serverName: "apps-1",
      version: "17.6",
      appCount: 3,
    };
    const ready = cardFix(card, inventory({ postgres: [pg] }));
    expect(ready.mode).toBe("ready");
    expect(ready.rows[0]).toMatchObject({
      state: "ready",
      action: { type: "postgres", instanceId: "pg-1" },
    });
    expect(ready.rows[0]?.text).toContain(
      "Restarts Postgres on apps-1, about 10 s of downtime for 3 apps",
    );

    const running = cardFix(
      card,
      inventory({
        postgres: [pg],
        events: [
          event({ kind: "postgres", status: "running", target: "17.7" }),
        ],
      }),
    );
    expect(running.rows[0]?.state).toBe("patching");

    const current = cardFix(
      card,
      inventory({ postgres: [{ ...pg, version: "17.7" }] }),
    );
    expect(current).toMatchObject({
      mode: "automatic",
      rows: [{ state: "not_affected", text: "Runs Postgres 17.7" }],
    });
  });

  it("reads Ubuntu's fixed packages against what each server has", () => {
    const card = {
      watch: "OpenSSL",
      fix: "3.6.1",
      distro: [{ name: "Ubuntu 24.04", fix: "openssl 3.0.13-0ubuntu3.5" }],
    };
    expect(ubuntuPackagesOf(card)).toEqual([
      { name: "openssl", version: "3.0.13-0ubuntu3.5" },
    ]);
    const fix = cardFix(
      card,
      inventory({
        servers: [
          server(),
          server({
            id: "srv-2",
            appServerId: "as-2",
            name: "apps-2",
            host: host({ packages: { openssl: "3.0.13-0ubuntu3.4" } }),
          }),
          server({
            id: "srv-3",
            appServerId: "as-3",
            name: "apps-3",
            host: null,
          }),
        ],
        events: [
          event({
            packages: [
              {
                name: "libssl3t64",
                from: "3.0.13-0ubuntu3.4",
                to: "3.0.13-0ubuntu3.5",
              },
            ],
          }),
        ],
      }),
    );
    expect(fix.mode).toBe("automatic");
    expect(
      Object.fromEntries(fix.rows.map((row) => [row.subject.label, row.state])),
    ).toEqual({
      "apps-1": "patched",
      "apps-2": "patching",
      "apps-3": "unknown",
    });
  });

  it("asks for a restart when the fixed kernel is installed but not running", () => {
    const fix = cardFix(
      {
        watch: "OpenSSH",
        distro: [{ name: "Ubuntu 24.04", fix: "linux 6.8.0-49.49" }],
      },
      inventory({
        servers: [server({ host: host({ kernel: "6.8.0-48-generic" }) })],
      }),
    );
    expect(fix.mode).toBe("ready");
    expect(fix.rows[0]?.action).toEqual({ type: "reboot", serverId: "srv-1" });
  });

  it("keeps Docker on its major version", () => {
    const behind = cardFix(
      { watch: "Docker", fix: "29.1.3", distro: [] },
      inventory(),
    );
    expect(behind.rows[0]?.state).toBe("patching");
    const otherMajor = cardFix(
      { watch: "Docker", fix: "28.5.9, 30.0.1", distro: [] },
      inventory(),
    );
    expect(otherMajor.rows[0]?.state).toBe("waiting");
    const current = cardFix(
      { watch: "Caddy", fix: "2.10.1", distro: [] },
      inventory(),
    );
    expect(current.rows[0]).toMatchObject({
      state: "not_affected",
      text: "Runs Caddy 2.10.2",
    });
  });

  it("says that libraries are the app's to fix, and that Arch is not on the servers", () => {
    expect(
      cardFix({ watch: "React", fix: "19.2.1", distro: [] }, inventory()),
    ).toMatchObject({ mode: "app", rows: [] });
    expect(cardFix({ watch: "Arch", distro: [] }, inventory()).mode).toBe(
      "none",
    );
    expect(
      cardFix({ watch: "OpenSSH", fix: "10.2p1", distro: [] }, inventory())
        .rows[0]?.state,
    ).toBe("waiting");
  });
});

describe("readyPatches", () => {
  it("lists Postgres behind its newest minor and servers that need a restart", () => {
    const rows = readyPatches(
      inventory({
        servers: [
          server({
            host: host({
              rebootRequired: true,
              rebootPackages: ["linux-image-6.8.0-50-generic"],
            }),
          }),
        ],
        postgres: [
          {
            instanceId: "pg-1",
            appServerId: "as-1",
            serverId: "srv-1",
            serverName: "apps-1",
            version: "17.6",
            appCount: 1,
          },
        ],
      }),
      [{ name: "17", latest: "17.7" }],
    );
    expect(rows.map((row) => row.action?.type)).toEqual(["postgres", "reboot"]);
    expect(rows[1]?.text).toContain("restarts by itself at 04:00");
  });
});

describe("rebootUpdates", () => {
  it("names the new kernel next to the running one and each other package once", () => {
    expect(
      rebootUpdates({
        kernel: "6.8.0-147-generic",
        rebootPackages: [
          "linux-image-6.8.0-149-generic",
          "linux-base",
          "libc6",
          "libc6",
        ],
      }),
    ).toBe(
      "the new Linux kernel 6.8.0-149 (runs 6.8.0-147 now) and the updated libc6",
    );
  });

  it("picks the newest of several kernels by number, not by text", () => {
    expect(
      rebootUpdates({
        kernel: "6.8.0-49-generic",
        rebootPackages: [
          "linux-image-6.8.0-149-generic",
          "linux-image-6.8.0-50-generic",
        ],
      }),
    ).toBe("the new Linux kernel 6.8.0-149 (runs 6.8.0-49 now)");
  });

  it("says nothing when the server named no packages", () => {
    expect(
      rebootUpdates({ kernel: "6.8.0-147-generic", rebootPackages: [] }),
    ).toBeNull();
  });
});
