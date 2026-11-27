import type { StackOverview } from "~/features/apps/server/stack-overview";
import { describe, expect, it } from "vitest";
import { stackInputOf } from "~/features/home/components/stack-input";

const EMPTY = {
  servers: [],
  apps: [],
  databases: [],
  volumes: [],
} as unknown as StackOverview;

describe("stackInputOf", () => {
  it("adds Dokkr as a live, online moon of its server", () => {
    const input = stackInputOf(EMPTY, {
      id: "dokkr",
      serverId: "server-1",
      memoryBytes: 280_000_000,
    });
    expect(input.apps).toEqual([
      {
        id: "dokkr",
        name: "Dokkr",
        serverId: "server-1",
        cpuPercent: null,
        memoryBytes: 280_000_000,
        memoryLimitBytes: null,
        state: "live",
        online: true,
      },
    ]);
  });

  it("leaves Dokkr out when it runs on a server Dokkr does not manage", () => {
    expect(
      stackInputOf(EMPTY, { id: "dokkr", serverId: null, memoryBytes: 1 }).apps,
    ).toEqual([]);
    expect(stackInputOf(EMPTY).apps).toEqual([]);
  });
});
