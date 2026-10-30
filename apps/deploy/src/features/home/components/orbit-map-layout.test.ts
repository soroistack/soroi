import { describe, expect, it } from "vitest";
import { moonState } from "~/features/home/components/orbit-input";
import {
  launchPosition,
  layoutOrbitMap,
  moonBrightness,
  moonPosition,
  moonRadius,
  phaseOf,
  planetGlow,
  planetRadius,
  planetTone,
  ringSizes,
} from "~/features/home/components/orbit-map-layout";

const GB = 1024 ** 3;

function server(id: string, extra: Partial<{ memoryGb: number }> = {}) {
  return {
    id,
    name: id,
    status: "running",
    memoryGb: extra.memoryGb ?? 4,
    cpuPercent: 30,
    networks: [] as string[],
  };
}

function app(id: string, serverId: string | null) {
  return {
    id,
    name: id,
    serverId,
    cpuPercent: 10,
    memoryBytes: 0.2 * GB,
    memoryLimitBytes: 0.5 * GB,
    state: "live" as const,
  };
}

const stack = {
  servers: [
    { ...server("apps-1"), networks: ["p:1"] },
    server("apps-2", { memoryGb: 16 }),
  ],
  apps: [
    app("shop", "apps-1"),
    app("blog", "apps-1"),
    app("docs", "apps-1"),
    app("api", "apps-2"),
    app("orphan", null),
  ],
  databases: [
    { id: "db-1", name: "main-db", status: "available", networks: ["p:1"] },
    { id: "db-2", name: "lonely-db", status: "available", networks: [] },
  ],
};

describe("orbit map layout", () => {
  it("gives the same picture for the same input", () => {
    const first = layoutOrbitMap(stack, { width: 1000 });
    const second = layoutOrbitMap(
      { ...stack, servers: [...stack.servers].reverse() },
      { width: 1000 },
    );
    expect(second).toEqual(first);
    expect(phaseOf("apps-1")).toBe(phaseOf("apps-1"));
    expect(phaseOf("apps-1")).not.toBe(phaseOf("apps-2"));
  });

  it("puts moons on their own server's rings and skips apps without a server", () => {
    const layout = layoutOrbitMap(stack, { width: 1000 });
    expect(layout.planets.map((planet) => planet.id)).toEqual([
      "apps-1",
      "apps-2",
    ]);
    expect(layout.moons.map((moon) => moon.id).sort()).toEqual([
      "api",
      "blog",
      "docs",
      "shop",
    ]);
    const planet = layout.planets[0];
    for (const moon of layout.moons.filter((m) => m.serverId === "apps-1")) {
      expect(moon.cx).toBe(planet?.x);
      expect(planet?.rings).toContain(moon.orbit);
      const at = moonPosition(moon, 12.5);
      expect(Math.hypot(at.x - moon.cx, at.y - moon.cy)).toBeCloseTo(
        moon.orbit,
        5,
      );
    }
  });

  it("sizes planets by memory and lights them by CPU", () => {
    expect(planetRadius(16, 1)).toBeGreaterThan(planetRadius(4, 1));
    expect(planetRadius(512, 1)).toBe(34);
    expect(planetRadius(1, 1)).toBe(12);
    expect(planetGlow(null)).toBe(0.25);
    expect(planetGlow(0)).toBe(0.2);
    expect(planetGlow(100)).toBe(1);
    expect(planetGlow(250)).toBe(1);
    expect(planetTone("running", 85)).toBe("flare");
    expect(planetTone("running", 40)).toBe("ion");
    expect(planetTone("off", 40)).toBe("off");
  });

  it("sizes moons by memory use and lights them by CPU", () => {
    expect(moonRadius(GB, GB, 1)).toBe(6);
    expect(moonRadius(0, GB, 1)).toBe(2.5);
    expect(moonRadius(null, null, 1)).toBeGreaterThan(2.5);
    expect(moonBrightness(null)).toBe(0.5);
    expect(moonBrightness(100)).toBe(1);
  });

  it("links a database to the servers on its private network", () => {
    const layout = layoutOrbitMap(stack, { width: 1000 });
    const main = layout.satellites.find((s) => s.id === "db-1");
    const lonely = layout.satellites.find((s) => s.id === "db-2");
    expect(main?.links.map((link) => link.serverId)).toEqual(["apps-1"]);
    expect(lonely?.links).toEqual([]);
    expect(main?.x).toBe(layout.planets[0]?.x);
    for (const satellite of layout.satellites) {
      expect(satellite.y).toBeLessThan(layout.height);
      expect(satellite.x).toBeLessThanOrEqual(layout.width);
    }
  });

  it("returns an empty map without servers", () => {
    const layout = layoutOrbitMap(
      { servers: [], apps: [app("x", "gone")], databases: [] },
      { width: 800 },
    );
    expect(layout.planets).toEqual([]);
    expect(layout.moons).toEqual([]);
    expect(layout.height).toBe(0);
  });

  it("fits many apps on one small server and many servers on a phone", () => {
    const apps = Array.from({ length: 40 }, (_, index) =>
      app(`app-${String(index).padStart(2, "0")}`, "apps-1"),
    );
    const one = layoutOrbitMap(
      { servers: [server("apps-1")], apps, databases: [] },
      { width: 360 },
    );
    expect(one.moons).toHaveLength(40);
    expect(
      new Set(one.moons.map((moon) => moon.orbit)).size,
    ).toBeLessThanOrEqual(3);
    for (const moon of one.moons) {
      expect(Number.isFinite(moon.angle0)).toBe(true);
      expect(moon.cx + moon.orbit).toBeLessThanOrEqual(one.width);
    }

    const servers = Array.from({ length: 7 }, (_, index) =>
      server(`s-${index}`),
    );
    const phone = layoutOrbitMap(
      { servers, apps: [], databases: [] },
      { width: 360, maxColumns: 2 },
    );
    const columns = new Set(phone.planets.map((planet) => planet.x));
    expect(columns.size).toBeLessThanOrEqual(3);
    const rows = new Set(phone.planets.map((planet) => Math.round(planet.y)));
    expect(rows.size).toBeGreaterThanOrEqual(4);
    // The short last row is centred.
    expect(phone.planets.at(-1)?.x).toBeCloseTo(phone.width / 2, 0);
  });

  it("splits moons over rings with the last ring taking the rest", () => {
    expect(ringSizes(0, [6, 9, 12])).toEqual([]);
    expect(ringSizes(5, [6, 9, 12])).toEqual([5]);
    expect(ringSizes(20, [6, 9, 3])).toEqual([6, 9, 5]);
  });

  it("flies a launch from the planet to its moon's orbit", () => {
    const layout = layoutOrbitMap(stack, { width: 1000 });
    const moon = layout.moons[0];
    const planet = layout.planets.find((p) => p.id === moon?.serverId);
    if (!moon || !planet) throw new Error("No moon");
    const start = launchPosition(moon, planet.r, 0);
    expect(Math.hypot(start.x - moon.cx, start.y - moon.cy)).toBeCloseTo(
      planet.r,
      5,
    );
    const late = launchPosition(moon, planet.r, 2.39);
    expect(Math.hypot(late.x - moon.cx, late.y - moon.cy)).toBeGreaterThan(
      moon.orbit - 1,
    );
  });
});

describe("moon state", () => {
  it("shows a running deploy first, then a failed one", () => {
    expect(moonState({ status: "live", lastDeployment: null })).toBe("live");
    expect(
      moonState({
        status: "live",
        lastDeployment: { status: "building" },
      }),
    ).toBe("deploying");
    expect(
      moonState({
        status: "live",
        lastDeployment: { status: "failed" },
      }),
    ).toBe("failed");
    expect(moonState({ status: "stopped", lastDeployment: null })).toBe("idle");
  });
});
