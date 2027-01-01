import type { DocNode } from "~/features/doc/doc";
import { describe, expect, it } from "vitest";
import { markersToChecks, withoutMarkers } from "~/features/doc/checks";

const p = (text: string): DocNode => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});
const check = (text: string, checked = false): DocNode => ({
  type: "taskItem",
  attrs: { checked },
  content: [p(text)],
});

describe("checkbox markers", () => {
  it("turns pasted lines and list items into one checklist", () => {
    const doc = {
      type: "doc",
      content: [
        p("Shop"),
        p("[ ] Milk"),
        p("[] Bread"),
        p("- [x] Eggs"),
        {
          type: "bulletList",
          content: [
            { type: "listItem", content: [p("[ ] Tea")] },
            { type: "listItem", content: [p("Plain")] },
          ],
        },
      ],
    };
    expect(markersToChecks(doc).content).toEqual([
      p("Shop"),
      {
        type: "taskList",
        content: [
          check("Milk"),
          check("Bread"),
          check("Eggs", true),
          check("Tea"),
        ],
      },
      {
        type: "bulletList",
        content: [{ type: "listItem", content: [p("Plain")] }],
      },
    ]);
  });

  it("leaves links, code and unfinished markers alone", () => {
    const doc = {
      type: "doc",
      content: [
        p("[1] note"),
        p("[ ]"),
        p("see [ ] here"),
        { type: "codeBlock", content: [{ type: "text", text: "[ ] x" }] },
      ],
    };
    expect(markersToChecks(doc)).toBe(doc);
    expect(withoutMarkers("k\n- [ ] a\nb")).toBe("k\na\nb");
  });
});
