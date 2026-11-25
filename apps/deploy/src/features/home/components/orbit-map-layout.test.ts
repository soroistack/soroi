import type {
  OrbitInput,
  OrbitLayout,
} from "~/features/home/components/orbit-map-layout";
import { describe, expect, it } from "vitest";
import { moonState } from "~/features/home/components/orbit-input";
import {
  diskSpan,
  groupByNetwork,
  launchPath,
  launchPoint,
  layoutOrbitMap,
  MAP_WIDTH,
  moonRadius,
  orbitPosition,
  phaseOf,
  planetGlow,
  planetRadius,
  planetTone,
  ringSizes,
} from "~/features/home/components/orbit-map-layout";

const GB = 1024 ** 3;

function server(
  id: string,
  extra: Partial<OrbitInput["servers"][number]> = {},
): OrbitInput["servers"][number] {
  return {
    id,
    name: id,
    status: "running",
    memoryGb: 4,
    cpuPercent: 30,
    networks: [],
    sharedPostgres: false,
    ...extra,
  };
}

function app(
  id: string,
  serverId: string | null,
  extra: Partial<OrbitInput["apps"][number]> = {},
): OrbitInput["apps"][number] {
  return {
    id,
    name: id,
    serverId,
    cpuPercent: 10,
    memoryBytes: 0.2 * GB,
    memoryLimitBytes: 0.5 * GB,
    state: "live",
    online: false,
    ...extra,
  };
}

function database(id: string, networks: string[] = []) {
  return { id, name: id, status: "available", networks };
}

// Two app servers and a managed database on one private network, a lone server and a lone database.
const stack: OrbitInput = {
  servers: [
    server("apps-1", { networks: ["p:1"], sharedPostgres: true }),
    server("apps-2", { networks: ["p:1"], memoryGb: 16 }),
    server("solo"),
  ],
  apps: [
    app("shop", "apps-1", { online: true }),
    app("blog", "apps-1"),
    app("docs", "apps-1", { state: "failed" }),
    app("api", "apps-2", { state: "deploying" }),
    app("orphan", null),
  ],
  databases: [database("shop-db", ["p:1"]), database("archive")],
  volumes: [
    { id: "v1", sizeGb: 50, serverId: "apps-1" },
    { id: "v2", sizeGb: 10, serverId: "apps-1" },
    { id: "v3", sizeGb: 10, serverId: "apps-1" },
    { id: "v4", sizeGb: 10, serverId: "apps-1" },
    { id: "loose", sizeGb: 10, serverId: null },
  ],
};

// Every body with the circle it may use, and its label line.
function bodies(layout: OrbitLayout) {
  return [
    ...layout.planets.map((planet) => ({
      id: planet.id,
      x: planet.x,
      y: planet.y,
      r: planet.hitR,
      labelY: planet.labelY,
    })),
    ...layout.databases.map((db) => ({
      id: db.id,
      x: db.x,
      y: db.y,
      r: db.hitR,
      labelY: db.labelY,
    })),
  ];
}

function expectNoOverlaps(layout: OrbitLayout) {
  const all = bodies(layout);
  for (const [index, a] of all.entries()) {
    expect(a.x - a.r).toBeGreaterThanOrEqual(0);
    expect(a.x + a.r).toBeLessThanOrEqual(layout.width);
    expect(a.y - a.r).toBeGreaterThanOrEqual(0);
    // The two label lines fit inside the map.
    expect(a.labelY + 14).toBeLessThanOrEqual(layout.height);
    for (const b of all.slice(index + 1)) {
      const apart = Math.hypot(a.x - b.x, a.y - b.y);
      expect(apart, `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(a.r + b.r);
      // A label never runs into the body below it.
      if (Math.abs(a.x - b.x) < a.r + b.r && b.y > a.y) {
        expect(b.y - b.r).toBeGreaterThan(a.labelY);
      }
    }
  }
}

describe("orbit map layout", () => {
  it.each(["wide", "narrow"] as const)(
    "gives the same %s picture for the same input",
    (variant) => {
      const first = layoutOrbitMap(stack, variant);
      const second = layoutOrbitMap(
        { ...stack, servers: [...stack.servers].reverse() },
        variant,
      );
      expect(second).toEqual(first);
      expect(first.width).toBe(MAP_WIDTH[variant]);
      expect(first.height).toBeGreaterThan(0);
      expectNoOverlaps(first);
    },
  );

  it("places the narrow map in more rows than the wide one", () => {
    const rowsOf = (layout: OrbitLayout) =>
      new Set(bodies(layout).map((body) => body.y)).size;
    const wide = layoutOrbitMap(stack, "wide");
    const narrow = layoutOrbitMap(stack, "narrow");
    expect(rowsOf(narrow)).toBeGreaterThan(rowsOf(wide));
    expect(narrow.height / narrow.width).toBeGreaterThan(
      wide.height / wide.width,
    );
  });

  it("groups servers and their managed database by private network", () => {
    expect(groupByNetwork(stack)).toEqual([
      ["apps-1", "apps-2", "shop-db"],
      ["solo"],
      ["archive"],
    ]);
    const layout = layoutOrbitMap(stack, "wide");
    const group = (id: string) =>
      [...layout.planets, ...layout.databases].find((body) => body.id === id)
        ?.groupId;
    expect(group("apps-1")).toBe(group("shop-db"));
    expect(group("apps-2")).toBe(group("shop-db"));
    expect(group("solo")).not.toBe(group("apps-1"));
    // The group sits side by side: database right after its servers, on one line.
    const xs = ["apps-1", "apps-2", "shop-db"].map(
      (id) => bodies(layout).find((body) => body.id === id)?.x ?? 0,
    );
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(layout.networks).toEqual([
      expect.objectContaining({ groupId: group("shop-db") }),
    ]);
    const span = layout.networks[0];
    for (const id of ["apps-1", "apps-2", "shop-db"]) {
      const body = bodies(layout).find((entry) => entry.id === id);
      expect(body?.x).toBeGreaterThan(span?.x ?? 0);
      expect(body?.x).toBeLessThan((span?.x ?? 0) + (span?.width ?? 0));
    }
  });

  it("joins a managed database to the servers on its network only", () => {
    const layout = layoutOrbitMap(stack, "wide");
    expect(
      layout.tethers.map((tether) => [tether.databaseId, tether.serverId]),
    ).toEqual([
      ["shop-db", "apps-1"],
      ["shop-db", "apps-2"],
    ]);
    const db = layout.databases.find((entry) => entry.id === "shop-db");
    const planet = layout.planets.find((entry) => entry.id === "apps-2");
    const tether = layout.tethers.find((entry) => entry.serverId === "apps-2");
    const numbers = tether?.path.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    const [startX = 0, startY = 0] = numbers;
    const [endX = 0, endY = 0] = numbers.slice(-2);
    // It starts on the database's rim and ends on the planet's rim.
    expect(
      Math.hypot(startX - (db?.x ?? 0), startY - (db?.y ?? 0)),
    ).toBeCloseTo(db?.r ?? 0, 0);
    expect(
      Math.hypot(endX - (planet?.x ?? 0), endY - (planet?.y ?? 0)),
    ).toBeCloseTo(planet?.r ?? 0, 0);
    expect(
      layout.databases.find((entry) => entry.id === "archive"),
    ).toBeDefined();
  });

  it("draws a shared Postgres as a cube on its own outer orbit", () => {
    const layout = layoutOrbitMap(stack, "wide");
    expect(layout.cubes.map((cube) => cube.serverId)).toEqual(["apps-1"]);
    const planet = layout.planets.find((entry) => entry.id === "apps-1");
    const cube = layout.cubes[0];
    expect(cube?.cx).toBe(planet?.x);
    expect(cube?.orbit).toBeGreaterThan(planet?.rings.at(-1) ?? 0);
    expect((cube?.orbit ?? 0) + (cube?.size ?? 0)).toBeLessThanOrEqual(
      planet?.hitR ?? 0,
    );
    // The cube's orbit pushes the label down.
    expect(planet?.labelY).toBeGreaterThan(
      (planet?.y ?? 0) + (cube?.orbit ?? 0),
    );
  });

  it("puts moons on rings around their planet and marks apps with a live domain", () => {
    const layout = layoutOrbitMap(stack, "wide");
    expect(layout.moons.map((moon) => moon.id).sort()).toEqual([
      "api",
      "blog",
      "docs",
      "shop",
    ]);
    for (const moon of layout.moons) {
      const planet = layout.planets.find((entry) => entry.id === moon.serverId);
      expect(planet?.rings).toContain(moon.orbit);
      expect(moon.orbit + moon.r).toBeLessThanOrEqual(planet?.hitR ?? 0);
      expect(moon.hitR).toBeGreaterThanOrEqual(10);
    }
    expect(layout.moons.find((moon) => moon.id === "shop")?.online).toBe(true);
    expect(layout.moons.find((moon) => moon.id === "blog")?.online).toBe(false);
  });

  it("keeps many apps on at most five rings and inside the map", () => {
    const many: OrbitInput = {
      servers: [server("big", { memoryGb: 32 }), server("small")],
      apps: Array.from({ length: 60 }, (_, index) =>
        app(`app-${String(index).padStart(2, "0")}`, "big"),
      ),
      databases: [],
      volumes: [],
    };
    for (const variant of ["wide", "narrow"] as const) {
      const layout = layoutOrbitMap(many, variant);
      const big = layout.planets.find((planet) => planet.id === "big");
      expect(layout.moons).toHaveLength(60);
      expect(big?.rings.length).toBeLessThanOrEqual(5);
      expectNoOverlaps(layout);
    }
  });

  it("draws at most three disk arcs per planet and ignores loose disks", () => {
    const layout = layoutOrbitMap(stack, "wide");
    expect(layout.diskArcs.map((arc) => arc.id)).toEqual(["v1", "v2", "v3"]);
    expect(diskSpan(500)).toBeGreaterThan(diskSpan(10));
  });

  it("returns an empty map without servers or databases", () => {
    const layout = layoutOrbitMap(
      { servers: [], apps: [app("orphan", null)], databases: [], volumes: [] },
      "narrow",
    );
    expect(layout.height).toBe(0);
    expect(layout.planets).toEqual([]);
    expect(layout.moons).toEqual([]);
  });

  it("draws a workspace with only a managed database", () => {
    const layout = layoutOrbitMap(
      { servers: [], apps: [], databases: [database("main")], volumes: [] },
      "narrow",
    );
    expect(layout.databases).toHaveLength(1);
    expect(layout.tethers).toEqual([]);
    expectNoOverlaps(layout);
  });
});

describe("orbit map helpers", () => {
  it("sizes and lights planets and moons", () => {
    expect(planetRadius(2)).toBeLessThan(planetRadius(16));
    expect(planetRadius(1024)).toBe(30);
    expect(planetGlow(null)).toBe(0.25);
    expect(planetGlow(100)).toBe(1);
    expect(planetTone("running", 90)).toBe("flare");
    expect(planetTone("off", 90)).toBe("off");
    expect(planetTone("error", null)).toBe("danger");
    expect(moonRadius(null, null)).toBeLessThan(moonRadius(GB, GB));
  });

  it("splits moons over rings, the last ring takes the rest", () => {
    expect(ringSizes(3, [4, 6])).toEqual([3]);
    expect(ringSizes(12, [4, 6])).toEqual([4, 8]);
    expect(ringSizes(0, [4])).toEqual([]);
  });

  it("gives each server a stable phase", () => {
    expect(phaseOf("a")).toBe(phaseOf("a"));
    expect(phaseOf("a")).not.toBe(phaseOf("b"));
    expect(phaseOf("a")).toBeGreaterThanOrEqual(0);
    expect(phaseOf("a")).toBeLessThan(1);
  });

  it("places moons on their orbit and flies deploys from the planet rim to the moon", () => {
    const layout = layoutOrbitMap(stack, "wide");
    const moon = layout.moons.find((entry) => entry.id === "api");
    const planet = layout.planets.find((entry) => entry.id === "apps-2");
    if (!moon || !planet) throw new Error("no moon");
    const start = orbitPosition(moon);
    expect(Math.hypot(start.x - moon.cx, start.y - moon.cy)).toBeCloseTo(
      moon.orbit,
      1,
    );
    const rim = launchPoint(moon, planet.r, 0);
    expect(Math.hypot(rim.x - moon.cx, rim.y - moon.cy)).toBeCloseTo(
      planet.r,
      1,
    );
    expect(launchPoint(moon, planet.r, 1)).toEqual(start);
    expect(moon.launch).toBe(launchPath(moon, planet.r));
    expect(
      layout.moons.find((entry) => entry.id === "shop")?.launch,
    ).toBeNull();
    // Outer rings turn slower.
    const periods = layout.moons.map((entry) => entry.period);
    expect(Math.min(...periods)).toBeCloseTo(60, 0);
  });

  it("shows deploys first in the moon state", () => {
    const base = { domains: [], live: null } as const;
    expect(
      moonState({
        ...base,
        status: "live",
        lastDeployment: { status: "building" },
      }),
    ).toBe("deploying");
    expect(
      moonState({
        ...base,
        status: "live",
        lastDeployment: { status: "failed" },
      }),
    ).toBe("failed");
    expect(moonState({ ...base, status: "live", lastDeployment: null })).toBe(
      "live",
    );
    expect(moonState({ ...base, status: "new", lastDeployment: null })).toBe(
      "idle",
    );
    expect(
      moonState({
        ...base,
        status: "live",
        lastDeployment: null,
        domains: [{ status: "error" }],
      }),
    ).toBe("failed");
  });
});
