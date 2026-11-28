import { describe, expect, test } from "vitest";
import {
  highlightLines,
  splitHighlighted,
} from "~/features/browse/server/highlight";

describe("highlightLines", () => {
  test("gives one line of HTML per source line", () => {
    const lines = highlightLines(
      "main.ts",
      "export function main() {\n  return 42;\n}\n",
    );
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("hljs-keyword");
    expect(lines[1]).toContain("42");
  });

  test("escapes HTML in files it does not know", () => {
    expect(highlightLines("notes", "<b>hi</b>\n")).toEqual([
      "&lt;b&gt;hi&lt;/b&gt;",
    ]);
  });

  test("closes and reopens spans across line breaks", () => {
    expect(splitHighlighted('<span class="c">/* a\nb */</span>x')).toEqual([
      '<span class="c">/* a</span>',
      '<span class="c">b */</span>x',
    ]);
  });
});
