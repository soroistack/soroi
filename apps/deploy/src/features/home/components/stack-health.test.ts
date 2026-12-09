import { describe, expect, it } from "vitest";
import {
  appCardState,
  loadColor,
  loadWord,
  serverPressure,
  stackHealth,
} from "~/features/home/components/stack-health";
import { createFormat } from "~/features/i18n/format";
import { createTranslator } from "~/features/i18n/translator";

const calm = { cpu: 8, memory: 40, disk: 46 };

const en = createTranslator("en");
const enFormat = createFormat("en");

describe("appCardState", () => {
  it("shows deploys first", () => {
    const base = { domains: [], live: null } as const;
    expect(
      appCardState({
        ...base,
        status: "live",
        lastDeployment: { status: "building" },
      }),
    ).toBe("deploying");
    expect(
      appCardState({
        ...base,
        status: "live",
        lastDeployment: { status: "failed" },
      }),
    ).toBe("deployFailed");
    expect(
      appCardState({
        ...base,
        status: "failed",
        lastDeployment: { status: "failed" },
      }),
    ).toBe("failed");
    expect(
      appCardState({ ...base, status: "live", lastDeployment: null }),
    ).toBe("live");
    expect(appCardState({ ...base, status: "new", lastDeployment: null })).toBe(
      "idle",
    );
    expect(
      appCardState({
        ...base,
        status: "live",
        lastDeployment: null,
        domains: [{ status: "error" }],
      }),
    ).toBe("failed");
  });
});

describe("loadColor and loadWord", () => {
  it("stays ion while calm and turns danger when maxed out", () => {
    expect(loadColor(null)).toBe("var(--color-fg-subtle)");
    expect(loadColor(30)).toBe("var(--color-ion)");
    expect(loadColor(62)).toContain("var(--color-flare)");
    expect(loadColor(95)).toBe("var(--color-danger)");
    expect([30, 60, 80, 95].map((percent) => loadWord(en, percent))).toEqual([
      "Calm",
      "Busy",
      "Hot",
      "Maxed out",
    ]);
  });
});

describe("serverPressure", () => {
  it("counts memory and disk only when they run low", () => {
    expect(serverPressure({ cpu: 12, memory: 70, disk: 74 })).toEqual({
      key: "CPU",
      value: 12,
    });
    expect(serverPressure({ cpu: 12, memory: 91, disk: 74 })).toEqual({
      key: "Memory",
      value: 91,
    });
    expect(serverPressure({ cpu: 12, memory: null, disk: 88 })).toEqual({
      key: "Disk",
      value: 88,
    });
  });
});

describe("stackHealth", () => {
  const server = (name: string, load = calm) => ({
    name,
    notRunning: null,
    load,
  });
  const app = (name: string, state = "live" as const) => ({ name, state });

  it("says all is well when every app is live and servers are calm", () => {
    expect(
      stackHealth(en, enFormat, {
        servers: [server("a"), server("b")],
        apps: [app("x"), app("y")],
      }),
    ).toEqual({
      tone: "ok",
      headline: "All 2 apps live",
      detail: "2 servers, all calm.",
    });
  });

  it("puts a down app before a busy server", () => {
    const health = stackHealth(en, enFormat, {
      servers: [server("a", { cpu: 95, memory: 40, disk: 40 })],
      apps: [app("x"), { name: "y", state: "failed" }],
    });
    expect(health.tone).toBe("down");
    expect(health.headline).toBe("y is down");
    expect(health.detail).toBe("1 other app live.");
  });

  it("tells a failed deploy apart from a down app", () => {
    expect(
      stackHealth(en, enFormat, {
        servers: [server("a")],
        apps: [app("x"), { name: "y", state: "deployFailed" }],
      }),
    ).toEqual({
      tone: "down",
      headline: "Last deploy failed for y",
      detail: "Visitors still get the previous version.",
    });
    expect(
      stackHealth(en, enFormat, {
        servers: [server("a")],
        apps: [
          { name: "x", state: "failed" },
          { name: "y", state: "deployFailed" },
        ],
      }).detail,
    ).toBe("1 other app live. Last deploy failed for y.");
  });

  it("names a server that does not run", () => {
    expect(
      stackHealth(en, enFormat, {
        servers: [
          server("a"),
          { name: "b", notRunning: "Starting", load: null },
        ],
        apps: [app("x")],
      }).headline,
    ).toBe("b is starting");
  });

  it("names the busiest server and what is high", () => {
    const health = stackHealth(en, enFormat, {
      servers: [
        server("a", { cpu: 55, memory: 40, disk: 40 }),
        server("b", { cpu: 20, memory: 92, disk: 40 }),
      ],
      apps: [app("x"), { name: "y", state: "deploying" }],
    });
    expect(health).toEqual({
      tone: "down",
      headline: "b is maxed out",
      detail: "Memory at 92%. Deploying y. 1 app live.",
    });
  });

  it("shows deploys when servers are calm", () => {
    expect(
      stackHealth(en, enFormat, {
        servers: [server("a")],
        apps: [app("x"), { name: "y", state: "deploying" }],
      }),
    ).toEqual({
      tone: "changing",
      headline: "Deploying y",
      detail: "1 app live. Servers are calm.",
    });
  });
});
