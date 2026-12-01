import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { nodeFiles } from "../agent-context";
import { assertNoEscapingSymlinks } from "./git-source";

describe("assertNoEscapingSymlinks", () => {
  let base = "";
  let dir = "";
  const check = () => assertNoEscapingSymlinks({ files: nodeFiles }, dir);

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "dokkr-links-"));
    dir = join(base, "src");
    await mkdir(join(dir, "app"), { recursive: true });
    await writeFile(join(dir, "app", "file"), "x");
    await writeFile(join(base, "secret"), "x");
    await mkdir(join(base, "src-other"));
  });

  afterEach(() => rm(base, { recursive: true, force: true }));

  it("allows links inside the checkout and broken links", async () => {
    await symlink("app/file", join(dir, "inside"));
    await symlink(".", join(dir, "self"));
    await symlink("/nowhere/at/all", join(dir, "broken"));
    await expect(check()).resolves.toBeUndefined();
  });

  it.each([
    ["the root", "/"],
    ["a device", "/dev/zero"],
    ["a file next to the checkout", "../secret"],
    ["a folder with the same prefix", "../src-other"],
  ])("refuses a link to %s", async (_, target) => {
    await symlink(target, join(dir, "link"));
    await expect(check()).rejects.toThrow("leaves the repository");
  });

  it("refuses a link that escapes through another link", async () => {
    await symlink("..", join(dir, "app", "up"));
    await symlink("app/up/../secret", join(dir, "chain"));
    await expect(check()).rejects.toThrow("leaves the repository");
  });
});
