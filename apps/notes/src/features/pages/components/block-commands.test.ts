import { describe, expect, test } from "vitest";
import { findBlockCommands } from "~/features/pages/components/block-commands";

function ids(query: string) {
  return findBlockCommands(query).map((command) => command.id);
}

describe("findBlockCommands", () => {
  test("an empty query lists every command", () => {
    expect(ids("")).toHaveLength(10);
  });

  test("matches labels and words by their start", () => {
    expect(ids("head")).toEqual(["heading1", "heading2", "heading3"]);
    expect(ids("h2")).toEqual(["heading2"]);
    expect(ids("li")).toEqual([
      "bulletList",
      "orderedList",
      "horizontalRule",
      "pageLink",
    ]);
    expect(ids("quo")).toEqual(["blockquote"]);
  });

  test("a word in the middle of a label does not match", () => {
    expect(ids("ock")).toEqual([]);
  });
});
