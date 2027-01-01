import { describe, expect, it } from "vitest";
import { workerTypeFor } from "~/features/databases/server/test-restore";

describe("workerTypeFor", () => {
  it("sizes the worker's disk for two copies", () => {
    expect(workerTypeFor(1024 ** 3)?.name).toBe("cx23");
    expect(workerTypeFor(20 * 1024 ** 3)?.name).toBe("cx33");
    expect(workerTypeFor(500 * 1024 ** 3)).toBeNull();
  });
});
