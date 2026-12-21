import { describe, expect, it } from "vitest";
import {
  hasFormatting,
  parseNotes,
  setCheck,
} from "~/features/events/notes-markdown";

const text = (value: string) => ({ type: "text", text: value });

describe("parseNotes", () => {
  it("reads a shopping list with sections, checkboxes and links", () => {
    expect(
      parseNotes(
        "## BASE\n- [ ] Lavash, **3 packs**\n  - [x] [Dill](https://selver.ee/till_(20g))\n1. *Pay*",
      ),
    ).toEqual([
      { type: "heading", level: 2, content: [text("BASE")] },
      {
        type: "check",
        indent: 0,
        done: false,
        content: [
          text("Lavash, "),
          { type: "bold", children: [text("3 packs")] },
        ],
      },
      {
        type: "check",
        indent: 1,
        done: true,
        content: [
          {
            type: "link",
            href: "https://selver.ee/till_(20g)",
            children: [text("Dill")],
          },
        ],
      },
      {
        type: "item",
        indent: 0,
        marker: "1.",
        content: [{ type: "italic", children: [text("Pay")] }],
      },
    ]);
  });

  it("links a bare address without the punctuation after it", () => {
    expect(parseNotes("(see https://soroi.dev/a_b_c).")[0]!.content).toEqual([
      text("(see "),
      {
        type: "link",
        href: "https://soroi.dev/a_b_c",
        children: [text("https://soroi.dev/a_b_c")],
      },
      text(")."),
    ]);
  });

  it("never links a script", () => {
    expect(hasFormatting("[x](javascript:alert(1))")).toBe(false);
  });

  it("leaves plain text alone", () => {
    const plain =
      "HAM & CHEESE\n\n  2 * 3 * 4 = 24, file_name_here\n#12 at the door\n<b>x</b> 5*3*2";
    expect(hasFormatting(plain)).toBe(false);
    expect(parseNotes(plain)).toHaveLength(5);
  });
});

describe("setCheck", () => {
  it("changes only the box of its own line", () => {
    expect(setCheck("# List\r\n- [ ] Milk\r\n- [x] Eggs [ ]", 1, true)).toBe(
      "# List\r\n- [x] Milk\r\n- [x] Eggs [ ]",
    );
    expect(setCheck("- [ ] Milk\n- [X] Eggs [x]", 1, false)).toBe(
      "- [ ] Milk\n- [ ] Eggs [x]",
    );
  });
});
