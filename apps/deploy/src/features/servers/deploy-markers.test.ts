import { describe, expect, it } from "vitest";
import {
  deployMarkersOf,
  dokkrDeployMarkersOf,
} from "~/features/servers/deploy-markers";

const at = (iso: string) => new Date(iso);
const deploy = (
  overrides: Partial<Parameters<typeof deployMarkersOf>[0][number]>,
) => ({
  id: "d1",
  appId: "api",
  appName: "api",
  number: 3,
  status: "live" as const,
  startedAt: at("2026-11-24T10:00:00Z"),
  finishedAt: at("2026-11-24T10:01:00Z"),
  ...overrides,
});

describe("deployMarkersOf", () => {
  const onServer = new Set(["api"]);

  it("marks finished deploys when they ended and running ones when they started", () => {
    expect(
      deployMarkersOf(
        [
          deploy({ id: "a" }),
          deploy({ id: "b", status: "superseded", number: 2 }),
          deploy({ id: "c", status: "failed", number: 4 }),
          deploy({ id: "d", status: "building", number: 5, finishedAt: null }),
        ],
        onServer,
      ),
    ).toEqual([
      {
        id: "a",
        t: Date.parse("2026-11-24T10:01:00Z"),
        label: "api #3",
        tone: "neutral",
      },
      {
        id: "b",
        t: Date.parse("2026-11-24T10:01:00Z"),
        label: "api #2",
        tone: "neutral",
      },
      {
        id: "c",
        t: Date.parse("2026-11-24T10:01:00Z"),
        label: "api #4 failed",
        tone: "danger",
      },
      {
        id: "d",
        t: Date.parse("2026-11-24T10:00:00Z"),
        label: "api #5 deploying",
        tone: "neutral",
      },
    ]);
  });

  it("skips other servers' apps and deploys that changed nothing", () => {
    expect(
      deployMarkersOf(
        [
          deploy({ appId: "shop" }),
          deploy({ status: "queued", startedAt: null, finishedAt: null }),
          deploy({ status: "cancelled" }),
        ],
        onServer,
      ),
    ).toEqual([]);
  });
});

describe("dokkrDeployMarkersOf", () => {
  it("marks each deploy of Soroi Deploy itself with its commit", () => {
    expect(
      dokkrDeployMarkersOf([
        { at: new Date("2026-11-24T10:25:32Z"), commit: "5c2d941" },
      ]),
    ).toEqual([
      {
        id: `dokkr-${Date.parse("2026-11-24T10:25:32Z")}`,
        t: Date.parse("2026-11-24T10:25:32Z"),
        label: "Soroi Deploy 5c2d941",
        tone: "neutral",
      },
    ]);
  });
});
