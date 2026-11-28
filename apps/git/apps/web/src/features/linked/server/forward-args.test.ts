import { describe, expect, test } from "vitest";
import { pushArgs, pushReport } from "~/features/linked/server/forward-args";

const zero = "0".repeat(40);

describe("pushArgs", () => {
  test("asks the original for exactly the client's change", async () => {
    const ancestor = (a: string, b: string) =>
      Promise.resolve(a === "old" && b === "new");
    expect(
      await pushArgs(
        [
          { ref: "refs/heads/main", before: "old", after: "new" },
          { ref: "refs/heads/topic", before: zero, after: "t1" },
          { ref: "refs/heads/rewritten", before: "r1", after: "r2" },
          { ref: "refs/tags/gone", before: "g1", after: zero },
        ],
        ancestor,
      ),
    ).toEqual([
      "--force-with-lease=refs/heads/rewritten:r1",
      "--force-with-lease=refs/tags/gone:g1",
      "new:refs/heads/main",
      "t1:refs/heads/topic",
      "+r2:refs/heads/rewritten",
      ":refs/tags/gone",
    ]);
  });
});

describe("pushReport", () => {
  test("keeps the original's own lines and the refused refs", () => {
    const stdout =
      "To https://gitlab.test/g/p.git\n!\tabc:refs/heads/main\t[remote rejected] (pre-receive hook declined)\nDone\n";
    const stderr =
      "remote: GitLab: You are not allowed to push code to protected branches on this project.\nTo https://gitlab.test/g/p.git\nerror: failed to push some refs";
    expect(pushReport(stdout, stderr)).toEqual([
      "GitLab: You are not allowed to push code to protected branches on this project.",
      "refs/heads/main [remote rejected] (pre-receive hook declined)",
    ]);
  });

  test("falls back to git's error lines", () => {
    expect(
      pushReport(
        "",
        "fatal: unable to access 'https://x/': Could not resolve host",
      ),
    ).toEqual(["fatal: unable to access 'https://x/': Could not resolve host"]);
  });
});
