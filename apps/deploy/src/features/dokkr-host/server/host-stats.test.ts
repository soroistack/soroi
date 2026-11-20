import { describe, expect, it } from "vitest";
import { cpuPercent, cpuTimes } from "~/features/dokkr-host/server/host-stats";

const cpu = (idle: number, busy: number) => ({
  model: "test",
  speed: 1,
  times: { user: busy, nice: 0, sys: 0, idle, irq: 0 },
});

describe("cpuPercent", () => {
  it("is the busy share of the time between two samples", () => {
    const before = cpuTimes([cpu(100, 100), cpu(100, 100)]);
    const after = cpuTimes([cpu(175, 125), cpu(150, 150)]);
    expect(cpuPercent(before, after)).toBe(38);
  });

  it("is 0 when no time passed", () => {
    const sample = cpuTimes([cpu(100, 50)]);
    expect(cpuPercent(sample, sample)).toBe(0);
  });

  it("stays within 0 and 100 when counters jump", () => {
    expect(cpuPercent(cpuTimes([cpu(500, 0)]), cpuTimes([cpu(100, 900)]))).toBe(
      100,
    );
  });
});
