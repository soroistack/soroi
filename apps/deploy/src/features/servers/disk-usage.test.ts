import { describe, expect, it } from "vitest";
import { diskUsage } from "~/features/servers/disk-usage";

const GIB = 2 ** 30;

describe("disk usage", () => {
  it("counts the reserved blocks as full, as df does", () => {
    expect(
      diskUsage({
        diskUsedBytes: 35 * GIB,
        diskTotalBytes: 38 * GIB,
        diskFreeBytes: 1 * GIB,
      }),
    ).toMatchObject({
      label: "35.0 / 38.0 GB",
      freeBytes: GIB,
      tone: "danger",
    });
  });

  it("falls back to total minus used for agents that send no free space", () => {
    const usage = diskUsage({
      diskUsedBytes: 33 * GIB,
      diskTotalBytes: 38 * GIB,
    });
    expect(usage?.freeBytes).toBe(5 * GIB);
    expect(usage?.tone).toBe("warning");
    expect(Math.round(usage?.percent ?? 0)).toBe(87);
  });

  it("is ok below 85% and null without a report", () => {
    expect(
      diskUsage({ diskUsedBytes: 17 * GIB, diskTotalBytes: 38 * GIB })?.tone,
    ).toBe("ok");
    expect(diskUsage(null)).toBeNull();
    expect(diskUsage({ diskUsedBytes: 0, diskTotalBytes: 0 })).toBeNull();
  });
});
