import { describe, expect, test } from "vitest";
import { roleAtLeast, validRepoName } from "~/features/repos/repos";

describe("validRepoName", () => {
  test("allows letters, digits, dots, dashes and underscores, but no .git ending", () => {
    expect(validRepoName("web-app")).toBe(true);
    expect(validRepoName("my_repo.v2")).toBe(true);
    expect(validRepoName("has space")).toBe(false);
    expect(validRepoName("ends.git")).toBe(false);
    expect(validRepoName("ENDS.GIT")).toBe(false);
    expect(validRepoName("")).toBe(false);
    expect(validRepoName(".hidden")).toBe(false);
  });
});

describe("roleAtLeast", () => {
  test("orders none, read, write and admin", () => {
    expect(roleAtLeast("admin", "write")).toBe(true);
    expect(roleAtLeast("write", "write")).toBe(true);
    expect(roleAtLeast("read", "write")).toBe(false);
    expect(roleAtLeast("none", "read")).toBe(false);
  });
});
