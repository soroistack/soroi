import { describe, expect, it } from "vitest";

import { BUILDER_CPU_SHARES, builderMemoryMb, ensureBuilder } from "./build";
import { createHostTestContext } from "./host-test-context";

const GIB = 2 ** 30;

describe("builderMemoryMb", () => {
  it("gives the builder half of the server's memory", () => {
    expect(builderMemoryMb(4 * GIB)).toBe(2048);
    expect(builderMemoryMb(8 * GIB)).toBe(4096);
    expect(builderMemoryMb(16 * GIB)).toBe(8192);
  });

  it("never goes below 1 GB", () => {
    expect(builderMemoryMb(1 * GIB)).toBe(1024);
    expect(builderMemoryMb(0)).toBe(1024);
  });
});

describe("ensureBuilder", () => {
  it("keeps a builder that already exists", async () => {
    const host = createHostTestContext();

    await ensureBuilder(host.ctx);

    expect(host.lines()).toEqual(["docker buildx inspect dokkr-builder"]);
  });

  it("creates a builder with half the memory and low CPU priority", async () => {
    const host = createHostTestContext({
      respond: (call) => (call.args[1] === "inspect" ? { code: 1 } : undefined),
    });

    await ensureBuilder(host.ctx);

    // The test server has 4 GiB and 2 cores.
    expect(host.lines()).toEqual([
      "docker buildx inspect dokkr-builder",
      "docker buildx create --name dokkr-builder --driver docker-container" +
        " --driver-opt memory=2048m --driver-opt memory-swap=2048m" +
        " --driver-opt cpu-period=100000 --driver-opt cpu-quota=150000" +
        ` --driver-opt cpu-shares=${BUILDER_CPU_SHARES}`,
    ]);
  });
});
