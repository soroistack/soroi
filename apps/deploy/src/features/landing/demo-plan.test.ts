import { describe, expect, it } from "vitest";
import {
  buildServerQuote,
  buildVolumeQuote,
} from "~/features/billing/server/quote";
import { DATABASE_SIZES } from "~/features/databases/databases";
import {
  buildDemoPlan,
  demoLocation,
  EXAMPLE_PRICES,
  EXAMPLE_SERVER_IP,
  launchTimeline,
  planTimeline,
} from "~/features/landing/demo-plan";
import { parseLaunchPrompt } from "~/features/landing/launch-prompt";
import { fakePricing } from "~/providers/hetzner/fake/catalog";
import { toPricing } from "~/providers/hetzner/resources/pricing";

// The default markup (DOKKR_MARKUP_PCT=20) on the fake Hetzner catalog.
const catalog = { pricing: toPricing(fakePricing()), markupBasisPoints: 2000 };

describe("example prices", () => {
  it("match billing's quotes in every example location", () => {
    for (const location of ["fsn1", "nbg1", "hel1"]) {
      const server = buildServerQuote(catalog, {
        serverType: "cx23",
        location,
        primaryIpv4: true,
        primaryIpv6: true,
        backups: true,
      });
      const dbServer = buildServerQuote(catalog, {
        serverType: DATABASE_SIZES.small.serverType,
        location,
        primaryIpv4: true,
        primaryIpv6: true,
        backups: false,
      });
      const dbVolume = buildVolumeQuote(catalog, {
        sizeGb: DATABASE_SIZES.small.volumeGb,
        location,
      });
      const disk = buildVolumeQuote(catalog, { sizeGb: 20, location });
      expect({
        smallServerCents: server.monthlyCents,
        smallDatabaseCents: dbServer.monthlyCents + dbVolume.monthlyCents,
        extraDisk20GbCents: disk.monthlyCents,
      }).toEqual(EXAMPLE_PRICES);
    }
  });
});

describe("demoLocation", () => {
  it("uses the nearest location that has example prices", () => {
    expect(demoLocation("Europe/Tallinn")).toBe("hel1");
    expect(demoLocation("Europe/Berlin")).toBe("fsn1");
    expect(demoLocation("America/New_York")).toBe("fsn1");
    expect(demoLocation(undefined)).toBe("fsn1");
  });
});

describe("buildDemoPlan", () => {
  it("plans server, database, domain and deploy for the hero example", () => {
    const plan = buildDemoPlan(
      parseLaunchPrompt(
        "I have an app called combobulator on GitHub. It uses Postgres. Put it online at combobulator.app.",
      ),
      "hel1",
    );
    expect(plan.appName).toBe("combobulator");
    expect(plan.steps.map((step) => step.id)).toEqual([
      "server",
      "database",
      "domain",
      "deploy",
    ]);
    expect(plan.steps[0]?.title).toBe("Small server in Helsinki, FI");
    expect(plan.steps[3]?.title).toBe("Deploy from GitHub on every push");
    expect(plan.monthlyCents).toBe(707 + 737);
    expect(plan.liveUrl).toBe("https://combobulator.app");
    expect(plan.notes).toEqual([]);
  });

  it("leaves MySQL out with a note and falls back to the server IP", () => {
    const plan = buildDemoPlan(
      parseLaunchPrompt("my shop app on gitlab.com/ana/shop uses MySQL"),
      "fsn1",
    );
    expect(plan.steps.map((step) => step.id)).toEqual(["server", "deploy"]);
    expect(plan.steps[1]?.detail).toMatch(/^ana\/shop, branch main\./);
    expect(plan.steps[1]?.title).toBe("Deploy from GitLab on every push");
    expect(plan.monthlyCents).toBe(EXAMPLE_PRICES.smallServerCents);
    expect(plan.liveUrl).toBe(`http://${EXAMPLE_SERVER_IP}`);
    expect(plan.notes).toHaveLength(2);
    expect(plan.notes[0]).toMatch(/MySQL/);
  });

  it("says Git when no provider is named", () => {
    const plan = buildDemoPlan(parseLaunchPrompt("put it online"), "fsn1");
    expect(plan.steps.at(-1)?.title).toBe("Deploy from Git on every push");
    expect(plan.appName).toBe("my-app");
  });
});

describe("timelines", () => {
  it("reveals steps in order, then the price, then the launch button", () => {
    const events = planTimeline(4);
    expect(events.map((event) => event.type)).toEqual([
      "step",
      "step",
      "step",
      "step",
      "price",
      "ready",
    ]);
    const times = events.map((event) => event.at);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(times[0]).toBeGreaterThan(0);
  });

  it("ticks every step off before the app goes live", () => {
    const events = launchTimeline(3);
    expect(events.filter((event) => event.type === "done")).toHaveLength(3);
    const live = events.at(-1);
    expect(live?.type).toBe("live");
    for (const event of events.slice(0, -1)) {
      expect(event.at).toBeLessThanOrEqual(live?.at ?? 0);
    }
  });
});
