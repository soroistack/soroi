import { describe, expect, it } from "vitest";
import {
  CADDY_PIN_PATH,
  DOCKER_PIN_PATH,
  HOST_PATCHING_FILES,
  UNATTENDED_UPGRADES_PATH,
} from "~/features/apps/engine/host-patching";

import { ensureHostPatching } from "./host-patching";
import { createHostTestContext } from "./host-test-context";

describe("ensureHostPatching", () => {
  it("writes changed files and leaves current ones alone", async () => {
    const current = HOST_PATCHING_FILES[0];
    const host = createHostTestContext({
      files: { [current.path]: current.content },
    });
    await ensureHostPatching(host.ctx);
    expect(host.written.map((file) => file.path)).toEqual(
      HOST_PATCHING_FILES.slice(1).map((file) => file.path),
    );
    expect(host.files.get(UNATTENDED_UPGRADES_PATH)).toContain(
      "site=download.docker.com",
    );
  });

  it("stops before the new origins when a pin cannot be written", async () => {
    const host = createHostTestContext();
    const write = host.ctx.files.write;
    host.ctx.files.write = (path, content, mode) =>
      path === CADDY_PIN_PATH
        ? Promise.reject(new Error("read-only"))
        : write(path, content, mode);
    await ensureHostPatching(host.ctx);
    expect(host.files.has(DOCKER_PIN_PATH)).toBe(true);
    expect(host.files.has(UNATTENDED_UPGRADES_PATH)).toBe(false);
    expect(host.logs.some((line) => line.includes("read-only"))).toBe(true);
  });
});
