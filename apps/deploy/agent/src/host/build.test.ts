import { describe, expect, it } from "vitest";

import { BUILDER_CPU_SHARES, ensureBuilder } from "./build";
import { createHostTestContext } from "./host-test-context";

describe("ensureBuilder", () => {
  it("keeps a builder that already exists", async () => {
    const host = createHostTestContext();

    await ensureBuilder(host.ctx);

    expect(host.lines()).toEqual(["docker buildx inspect orbit-builder-v2"]);
  });

  it("removes the old builder and creates one with low CPU priority", async () => {
    const host = createHostTestContext({
      respond: (call) => (call.args[1] === "inspect" ? { code: 1 } : undefined),
    });

    await ensureBuilder(host.ctx);

    // The test server has 4 GiB and 2 cores.
    expect(host.lines()).toEqual([
      "docker buildx inspect orbit-builder-v2",
      "docker buildx rm --force orbit-builder",
      "docker buildx create --name orbit-builder-v2 --driver docker-container" +
        " --driver-opt memory=3072m --driver-opt memory-swap=3072m" +
        " --driver-opt cpu-period=100000 --driver-opt cpu-quota=150000" +
        ` --driver-opt cpu-shares=${BUILDER_CPU_SHARES}`,
    ]);
  });

  it("creates the builder when no old builder is there to remove", async () => {
    const host = createHostTestContext({
      respond: (call) =>
        call.args[1] === "inspect" || call.args[1] === "rm"
          ? { code: 1 }
          : undefined,
    });

    await ensureBuilder(host.ctx);

    expect(host.lines().at(-1)).toContain(
      "buildx create --name orbit-builder-v2",
    );
  });
});
