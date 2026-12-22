import type { Draft } from "~/features/messages/format-input";
import { describe, expect, it } from "vitest";
import {
  continueLines,
  replaceTyped,
  toggleLines,
  toggleMark,
  typedQuery,
} from "~/features/messages/format-input";

// "|" is the caret, "[" and "]" are the selection.
function draft(marked: string): Draft {
  const open = marked.indexOf("[");
  if (open >= 0)
    return {
      text: marked.replace("[", "").replace("]", ""),
      selection: { start: open, end: marked.indexOf("]") - 1 },
    };
  const at = marked.indexOf("|");
  return { text: marked.replace("|", ""), selection: { start: at, end: at } };
}

describe("toggleMark", () => {
  it("puts marks around the words and takes them away again", () => {
    const bold = toggleMark(draft("see [this ]now"), "bold");
    expect(bold).toEqual(draft("see **[this]** now"));
    expect(toggleMark(bold, "bold")).toEqual(draft("see [this] now"));
  });
});

describe("toggleLines", () => {
  it("numbers the picked lines, and changes one kind to another", () => {
    const list = toggleLines(draft("[one\ntwo]"), "number");
    expect(list.text).toBe("1. one\n2. two");
    expect(toggleLines(draft("1. o|ne"), "quote").text).toBe("> one");
    expect(toggleLines(draft("> o|ne"), "quote").text).toBe("one");
  });
});

describe("continueLines", () => {
  it("goes on with a list and ends it after an empty item", () => {
    expect(continueLines("1. milk", "1. milk\n")).toEqual(
      draft("1. milk\n2. |"),
    );
    expect(continueLines("- a\n- ", "- a\n- \n")).toEqual(draft("- a\n|"));
  });

  it("leaves other changes alone", () => {
    expect(continueLines("milk", "milk\n")).toBeNull();
    expect(continueLines("- a", "- ab")).toBeNull();
  });
});

describe("typedQuery", () => {
  it("finds the name before the caret and puts the person in", () => {
    const typing = draft("hi @ma| there");
    const typed = typedQuery(typing)!;
    expect(typed).toEqual({ kind: "mention", text: "ma" });
    expect(replaceTyped(typing, typed, "@Mari Tamm ").text).toBe(
      "hi @Mari Tamm  there",
    );
  });

  it("does not see one inside an address or a time", () => {
    expect(typedQuery(draft("mari@so|"))).toBeNull();
    expect(typedQuery(draft("at 12:30|"))).toBeNull();
  });
});
