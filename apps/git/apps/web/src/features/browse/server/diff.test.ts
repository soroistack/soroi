import { describe, expect, test } from "vitest";
import { parseDiff } from "~/features/browse/server/diff";
import { splitRows } from "~/features/browse/split-rows";

const sample = `diff --git a/src/main.ts b/src/main.ts
index 1111111..2222222 100644
--- a/src/main.ts
+++ b/src/main.ts
@@ -1,3 +1,5 @@
 export function main() {
-  return 41;
+  return 42;
 }
+
diff --git a/docs/guide.md b/docs/handbook.md
similarity index 100%
rename from docs/guide.md
rename to docs/handbook.md
`;

describe("parseDiff", () => {
  test("reads files, line numbers, counts and renames", () => {
    const diff = parseDiff(sample);
    expect(diff.files).toHaveLength(2);
    const [main, renamed] = diff.files;
    expect(main).toMatchObject({
      newPath: "src/main.ts",
      status: "modified",
      additions: 2,
      deletions: 1,
    });
    expect(main?.hunks[0]?.lines).toEqual([
      { k: " ", o: 1, n: 1, t: "export function main() {" },
      { k: "-", o: 2, t: "  return 41;" },
      { k: "+", n: 2, t: "  return 42;" },
      { k: " ", o: 3, n: 3, t: "}" },
      { k: "+", n: 4, t: "" },
    ]);
    expect(renamed).toMatchObject({
      oldPath: "docs/guide.md",
      newPath: "docs/handbook.md",
      status: "renamed",
    });
  });

  test("pairs removed and added lines for the side by side view", () => {
    const lines = parseDiff(sample).files[0]?.hunks[0]?.lines ?? [];
    const rows = splitRows(lines);
    expect(rows[1]).toEqual({ left: lines[1], right: lines[2] });
    expect(rows.at(-1)).toEqual({ left: undefined, right: lines[4] });
  });
});
