import type { OrbitInput } from "~/features/home/components/orbit-map-layout";
import { describe, expect, it } from "vitest";
import { domainTone, moonState } from "~/features/home/components/orbit-input";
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
import {
  depotUsage,
  diskArcShape,
  discRadius,
  domainDotsRotation,
  VISIBLE_PER_BODY,
} from "~/features/home/components/orbit-map-outposts";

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

type Domain = NonNullable<OrbitInput["domains"]>[number];

function zone(id: string, serverIds: string[], status = "active"): Domain {
  return {
    id,
    name: id,
    kind: "zone",
    tone: domainTone(status),
    appId: null,
    serverIds,
  };
}

function appDomain(name: string, appId: string, status = "active"): Domain {
  return {
    id: `app:${name}`,
    name,
    kind: "app",
    tone: domainTone(status),
    appId,
    serverIds: [],
  };
}

const volume = (id: string, serverId: string | null, sizeGb = 20) => ({
  id,
  name: id,
  sizeGb,
  serverId,
});

const box = (id: string, usedBytes: number) => ({
  id,
  name: id,
  usedBytes,
  sizeBytes: 1000 * GB,
});

const outposted: OrbitInput = {
  ...stack,
  domains: [
    zone("example.com", ["apps-1"]),
    zone("pending.dev", ["gone-server", "apps-2"], "pending_delegation"),
    zone("nowhere.org", []),
    appDomain("shop.example.com", "shop"),
    appDomain("www.example.com", "shop", "pending_dns"),
    appDomain("orphan.example.com", "orphan"),
  ],
  volumes: [volume("data", "apps-1", 20), volume("spare", null, 10)],
  storage: [box("backups", 250 * GB)],
};

const many = (count: number, make: (index: number) => string) =>
  Array.from({ length: count }, (_, index) => make(index));

// Boxes around the things that do not move, to check that nothing overlaps.
function staticBoxes(layout: ReturnType<typeof layoutOrbitMap>) {
  return [
    ...layout.planets.map((p) => ({
      id: p.id,
      x0: p.x - p.r,
      x1: p.x + p.r,
      y0: p.y - p.r,
      y1: p.y + p.r,
    })),
    ...layout.depots.map((d) => ({
      id: d.id,
      x0: d.x - d.ringR,
      x1: d.x + d.ringR,
      y0: d.y - d.ringR,
      y1: d.y + d.ringR,
    })),
    ...layout.discs.map((d) => ({
      id: d.id,
      x0: d.x - d.r,
      x1: d.x + d.r,
      y0: d.y - d.r,
      y1: d.y + d.r,
    })),
    ...layout.overflows.map((o) => ({
      id: o.id,
      x0: o.x - 11,
      x1: o.x + 11,
      y0: o.y - 7,
      y1: o.y + 7,
    })),
  ];
}

function expectApartAndInside(layout: ReturnType<typeof layoutOrbitMap>) {
  const boxes = staticBoxes(layout);
  for (const box of boxes) {
    expect(box.x0, box.id).toBeGreaterThanOrEqual(0);
    expect(box.x1, box.id).toBeLessThanOrEqual(layout.width);
    expect(box.y0, box.id).toBeGreaterThanOrEqual(0);
    expect(box.y1, box.id).toBeLessThanOrEqual(layout.height);
  }
  boxes.forEach((a, index) => {
    for (const b of boxes.slice(index + 1)) {
      const apart =
        a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0;
      expect(apart, `${a.id} overlaps ${b.id}`).toBe(true);
    }
  });
}

describe("orbit map outposts", () => {
  const dotsOn = (
    layout: ReturnType<typeof layoutOrbitMap>,
    host: "moon" | "planet",
    id: string,
  ) =>
    layout.domainDots.find(
      (group) => group.host === host && group.hostId === id,
    );

  it("puts domains as small dots on the body they point at and drops the rest", () => {
    const layout = layoutOrbitMap(outposted, { width: 1000 });
    expect(dotsOn(layout, "planet", "apps-1")?.dots).toEqual([
      expect.objectContaining({ id: "example.com", tone: "active" }),
    ]);
    // The first server with a planet wins. A server that is gone is skipped.
    expect(dotsOn(layout, "planet", "apps-2")?.dots).toEqual([
      expect.objectContaining({ id: "pending.dev", tone: "pending" }),
    ]);
    expect(dotsOn(layout, "moon", "shop")).toMatchObject({
      cx: 0,
      cy: 0,
      more: 0,
      dots: [
        expect.objectContaining({ name: "shop.example.com", tone: "active" }),
        expect.objectContaining({ name: "www.example.com", tone: "pending" }),
      ],
    });
    // A zone that points nowhere and an app without a server are not drawn.
    const drawn = layout.domainDots.flatMap((group) =>
      group.dots.map((dot) => dot.id),
    );
    expect(drawn).not.toContain("nowhere.org");
    expect(drawn).not.toContain("app:orphan.example.com");
    expect(layout.domainDots).toHaveLength(3);
    expectApartAndInside(layout);
  });

  it("keeps domain dots clear of disks and moon rings, spread around their orbit", () => {
    const layout = layoutOrbitMap(outposted, { width: 1000 });
    const planet = layout.planets.find((p) => p.id === "apps-1");
    const planetDots = dotsOn(layout, "planet", "apps-1");
    const moon = layout.moons.find((m) => m.id === "shop");
    const moonDots = dotsOn(layout, "moon", "shop");
    if (!planet || !planetDots || !moon || !moonDots) {
      throw new Error("Missing dots");
    }
    const disk = diskArcShape(20, layout.scale);
    expect(planetDots.orbit - planetDots.dotR).toBeGreaterThan(
      planet.r + 5 * layout.scale + disk.width / 2,
    );
    // Moons on the first ring never touch the dots.
    expect(planetDots.orbit + planetDots.dotR).toBeLessThan(
      (planet.rings[0] ?? 0) - 6 * layout.scale,
    );
    expect(moonDots.orbit - moonDots.dotR).toBeGreaterThan(moon.r);
    expect(moonDots.dots.map((dot) => dot.offset)).toEqual([0, 3.14]);
    // Moon dots turn faster than planet dots, and both keep turning.
    expect(moonDots.speed).toBeGreaterThan(planetDots.speed);
    expect(domainDotsRotation(moonDots, 3)).not.toBe(
      domainDotsRotation(moonDots, 0),
    );
  });
  it("hugs attached disks around their planet and floats the others", () => {
    const layout = layoutOrbitMap(outposted, { width: 1000 });
    const planet = layout.planets.find((p) => p.id === "apps-1");
    const arc = layout.diskArcs.find((a) => a.id === "data");
    if (!planet || !arc) throw new Error("Missing disk");
    expect(arc.serverId).toBe("apps-1");
    expect(Math.hypot(arc.tipX - planet.x, arc.tipY - planet.y)).toBeCloseTo(
      planet.r + 5 * layout.scale,
      1,
    );
    expect(arc.tipX).toBeLessThan(planet.x);
    expect(layout.discs.map((d) => d.id)).toEqual(["spare"]);
    expect(diskArcShape(80, 1).width).toBeGreaterThan(
      diskArcShape(10, 1).width,
    );
    expect(diskArcShape(80, 1).sweep).toBeGreaterThan(
      diskArcShape(10, 1).sweep,
    );
    expect(diskArcShape(10_000, 1)).toEqual({ width: 4.5, sweep: 100 });
    expect(discRadius(10, 1)).toBe(3);
    expect(discRadius(10_000, 1)).toBe(7);
  });

  it("puts file storage in the outer lane with its usage", () => {
    const layout = layoutOrbitMap(outposted, { width: 1000 });
    const [depot] = layout.depots;
    expect(depot).toMatchObject({ id: "backups", used: 0.25 });
    expect(depot?.usage).toMatch(/^M.* A/);
    expect(layout.lanes.length).toBe(1);
    const lowest = Math.max(...layout.satellites.map((s) => s.y));
    expect(depot?.y).toBeGreaterThan(lowest);
    expect(depotUsage(0, 0)).toBe(0);
    expect(depotUsage(2, 1)).toBe(1);
    const empty = layoutOrbitMap(
      { ...outposted, storage: [box("new", 0)] },
      { width: 1000 },
    );
    expect(empty.depots[0]?.usage).toBe("");
  });

  it("shows three per body and a +N chip for the rest", () => {
    const input: OrbitInput = {
      ...outposted,
      domains: [
        ...many(12, (i) => `z${String(i).padStart(2, "0")}.com`).map((id) =>
          zone(id, ["apps-1"]),
        ),
        ...many(7, (i) => `d${i}.shop.com`).map((name) =>
          appDomain(name, "shop"),
        ),
        ...many(5, (i) => `lost${i}.org`).map((id) => zone(id, [])),
      ],
      volumes: [
        ...many(6, (i) => `disk-${i}`).map((id) => volume(id, "apps-1", 500)),
        ...many(4, (i) => `loose-${i}`).map((id) => volume(id, null)),
      ],
      storage: many(5, (i) => `box-${i}`).map((id) => box(id, 10 * GB)),
    };
    const layout = layoutOrbitMap(input, { width: 1000 });
    const onPlanet = dotsOn(layout, "planet", "apps-1");
    expect(onPlanet?.dots.map((dot) => dot.id)).toEqual([
      "z00.com",
      "z01.com",
      "z02.com",
    ]);
    expect(onPlanet?.more).toBe(9);
    expect(dotsOn(layout, "moon", "shop")?.dots).toHaveLength(VISIBLE_PER_BODY);
    expect(dotsOn(layout, "moon", "shop")?.more).toBe(4);
    expect(layout.diskArcs.filter((a) => a.serverId === "apps-1")).toHaveLength(
      3,
    );
    expect(layout.depots).toHaveLength(3);
    expect(layout.discs).toHaveLength(3);
    expect(
      Object.fromEntries(layout.overflows.map((o) => [o.id, o.count])),
    ).toEqual({
      "disks-apps-1": 3,
      "lane-storage": 2,
      "lane-disks": 1,
    });
    expectApartAndInside(layout);
    // On a phone the lane wraps into more rows and still nothing overlaps.
    const phone = layoutOrbitMap(input, { width: 360, maxColumns: 2 });
    expect(phone.lanes.length).toBeGreaterThan(1);
    expectApartAndInside(phone);
  });

  it("gives the same picture whatever the input order", () => {
    const first = layoutOrbitMap(outposted, { width: 800 });
    const second = layoutOrbitMap(
      {
        ...outposted,
        domains: [...(outposted.domains ?? [])].reverse(),
        volumes: [...(outposted.volumes ?? [])].reverse(),
      },
      { width: 800 },
    );
    expect(second).toEqual(first);
  });

  it("adds no lane and no outposts when there are none", () => {
    const plain = layoutOrbitMap(stack, { width: 1000 });
    const empty = layoutOrbitMap(
      { ...stack, domains: [], volumes: [], storage: [] },
      { width: 1000 },
    );
    expect(empty).toEqual(plain);
    expect(plain.lanes).toEqual([]);
    expect(plain.domainDots).toEqual([]);
    const none = layoutOrbitMap(
      { servers: [], apps: [], databases: [], storage: [box("b", 1)] },
      { width: 800 },
    );
    expect(none.height).toBe(0);
    expect(none.depots).toEqual([]);
  });

  it("maps DNS states to domain tones", () => {
    expect(domainTone("active")).toBe("active");
    expect(domainTone("pending_dns")).toBe("pending");
    expect(domainTone("pending_delegation")).toBe("pending");
    expect(domainTone("updating")).toBe("pending");
    expect(domainTone("error")).toBe("error");
  });
});
