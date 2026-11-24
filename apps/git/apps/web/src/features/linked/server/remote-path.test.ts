import { expect, test } from "vitest";
import { remotePath } from "~/features/linked/server/remote-path";

test("reads the provider path from a clone URL", () => {
  expect(
    remotePath("https://github.com/acme/api.git", "https://github.com"),
  ).toBe("acme/api");
  expect(
    remotePath("https://gitlab.test/group/sub/svc.git", "https://gitlab.test"),
  ).toBe("group/sub/svc");
  expect(
    remotePath(
      "https://example.test/gitlab/group/svc.git",
      "https://example.test/gitlab",
    ),
  ).toBe("group/svc");
});
