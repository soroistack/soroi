import { describe, expect, it } from "vitest";
import { serverLoad } from "~/features/servers/server-load";

const GIB = 2 ** 30;

describe("server load", () => {
  it("shows CPU and memory from the agent's last report", () => {
    expect(
      serverLoad(
        {
          cpuPercent: 12.4,
          memoryUsedBytes: 2.5 * GIB,
          memoryTotalBytes: 7.6 * GIB,
        },
        "running",
      ),
    ).toEqual({
      cpu: { percent: 12.4, label: "12%" },
      memory: { percent: (2.5 / 7.6) * 100, label: "2.5 / 7.6 GB" },
      disk: null,
    });
  });

  it("shows nothing without a report or while the server is not running", () => {
    const report = {
      cpuPercent: 50,
      memoryUsedBytes: GIB,
      memoryTotalBytes: 4 * GIB,
    };
    expect(serverLoad(null, "running")).toBeNull();
    expect(serverLoad(report, "off")).toBeNull();
    expect(
      serverLoad(
        { cpuPercent: null, memoryUsedBytes: null, memoryTotalBytes: null },
        "running",
      ),
    ).toBeNull();
  });

  it("leaves memory out when the agent reports no total", () => {
    expect(
      serverLoad(
        { cpuPercent: 3, memoryUsedBytes: 0, memoryTotalBytes: 0 },
        "running",
      ),
    ).toEqual({ cpu: { percent: 3, label: "3%" }, memory: null, disk: null });
  });

  it("adds the disk with its warning level", () => {
    const load = serverLoad(
      {
        cpuPercent: 3,
        memoryUsedBytes: GIB,
        memoryTotalBytes: 4 * GIB,
        diskUsedBytes: 35 * GIB,
        diskTotalBytes: 38 * GIB,
        diskFreeBytes: 1.5 * GIB,
      },
      "running",
    );
    expect(load?.disk).toMatchObject({
      label: "35.0 / 38.0 GB",
      tone: "danger",
    });
  });
});
