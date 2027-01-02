import type { DocNode } from "~/features/doc/doc";
import type { PlainPart } from "~/features/doc/plain";
import { describe, expect, it } from "vitest";
import { normalize } from "~/features/doc/doc";
import {
  addImage,
  checkToText,
  editText,
  joinCheckAbove,
  partsDoc,
  plainParts,
  removeImage,
  tick,
  toggleCheck,
} from "~/features/doc/plain";

const p = (text?: string): DocNode =>
  text
    ? { type: "paragraph", content: [{ type: "text", text }] }
    : { type: "paragraph" };
const img = (src: string): DocNode => ({
  type: "image",
  attrs: { src, alt: "Cat" },
});
const checks = (...items: [string, boolean][]): DocNode => ({
  type: "taskList",
  content: items.map(([text, checked]) => ({
    type: "taskItem",
    attrs: { checked },
    content: [p(text)],
  })),
});
const shown = (parts: PlainPart[]) =>
  parts.map((x) =>
    x.kind === "check"
      ? `${x.checked ? "[x]" : "[ ]"} ${x.text}`
      : x.kind === "text"
        ? x.text
        : "photo",
  );
const start = (text: string) =>
  plainParts({ type: "doc", content: text.split("\n").map(p) })!;
const roundTrip = (doc: DocNode) => partsDoc(plainParts(doc)!);

describe("plain pages", () => {
  it("keeps paragraphs, empty lines and photos through the round trip", () => {
    const doc = {
      type: "doc",
      content: [p("Milk"), p(), p("Bread"), img("/files/a"), img("local:b")],
    };
    expect(roundTrip(doc)).toEqual(doc);
    expect(plainParts(doc)!.map((x) => x.kind)).toEqual([
      "text",
      "image",
      "text",
      "image",
      "text",
    ]);
  });

  it("treats a new page as one empty text part", () => {
    expect(plainParts({ type: "doc" })).toMatchObject([
      { kind: "text", text: "" },
    ]);
    expect(normalize(roundTrip({ type: "doc" }))).toEqual(
      normalize({ type: "doc" }),
    );
  });

  it("adds a photo after a text part and removes it again", () => {
    const parts = plainParts({ type: "doc", content: [p("Hi")] })!;
    const added = addImage(parts, parts[0]!.key, "local:x").parts;
    expect(partsDoc(added).content).toEqual([
      p("Hi"),
      { type: "image", attrs: { src: "local:x" } },
    ]);
    const image = added.find((x) => x.kind === "image")!;
    expect(partsDoc(removeImage(added, image.key)).content).toEqual([p("Hi")]);
  });

  it("keeps checkboxes through the round trip", () => {
    const doc = {
      type: "doc",
      content: [
        p("Shop"),
        checks(["Milk", true], ["Bread", false], ["", false]),
        img("/files/a"),
      ],
    };
    expect(roundTrip(doc)).toEqual(doc);
  });

  it("turns typed and pasted markers into checkboxes with the cursor after them", () => {
    const parts = start("Shop\nLater");
    const typed = editText(parts, parts[0]!.key, "Shop\n[] Later");
    expect(shown(typed.parts)).toEqual(["Shop", "[ ] Later", ""]);
    expect(typed.cursor).toEqual({ key: typed.parts[1]!.key, at: 0 });

    const pasted = editText(
      parts,
      parts[0]!.key,
      "Shop\n- [ ] Milk\n[x] Bread\nEnd\nLater",
    );
    expect(shown(pasted.parts)).toEqual([
      "Shop",
      "[ ] Milk",
      "[x] Bread",
      "End\nLater",
    ]);
    expect(pasted.cursor).toEqual({ key: pasted.parts[3]!.key, at: 4 });
  });

  it("adds a checkbox on Enter and ends the list on an empty one", () => {
    const parts = plainParts({ type: "doc", content: [checks(["ab", true])] })!;
    const split = editText(parts, parts[0]!.key, "ab\n");
    expect(shown(split.parts)).toEqual(["[x] ab", "[ ] ", ""]);
    expect(split.parts[0]!.key).toBe(parts[0]!.key);
    expect(split.cursor).toEqual({ key: split.parts[1]!.key, at: 0 });
    const ended = editText(split.parts, split.parts[1]!.key, "\n");
    expect(shown(ended.parts)).toEqual(["[x] ab", ""]);
  });

  it("joins lines on Backspace without losing text", () => {
    const parts = plainParts({
      type: "doc",
      content: [p("Top"), checks(["a", false], ["b", false]), p("End"), p("z")],
    })!;
    const off = checkToText(parts, parts[1]!.key);
    expect(shown(off.parts)).toEqual(["Top\na", "[ ] b", "End\nz"]);
    expect(off.cursor).toEqual({ key: parts[0]!.key, at: 4 });
    const joined = joinCheckAbove(parts, parts[3]!.key);
    expect(shown(joined.parts)).toEqual(["Top", "[ ] a", "[ ] bEnd", "z"]);
    expect(joined.cursor).toEqual({ key: parts[2]!.key, at: 1 });
  });

  it("puts a box on the line with the cursor, ticks it and takes it off", () => {
    const parts = start("one\ntwo\nthree");
    const on = toggleCheck(parts, { key: parts[0]!.key, at: 5 });
    expect(shown(on.parts)).toEqual(["one", "[ ] two", "three"]);
    expect(on.cursor).toEqual({ key: on.parts[1]!.key, at: 1 });
    const ticked = tick(on.parts, on.parts[1]!.key);
    expect(shown(ticked)[1]).toBe("[x] two");
    expect(
      shown(toggleCheck(ticked, { key: ticked[1]!.key, at: 1 }).parts),
    ).toEqual(["one\ntwo\nthree"]);
  });

  it("refuses pages with formatting", () => {
    const bold = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Hi", marks: [{ type: "bold" }] }],
        },
      ],
    };
    const heading = {
      type: "doc",
      content: [{ type: "heading", content: [{ type: "text", text: "T" }] }],
    };
    const link = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "pageLink", attrs: { id: "a" } }],
        },
      ],
    };
    expect(plainParts(bold)).toBeNull();
    expect(plainParts(heading)).toBeNull();
    expect(plainParts(link)).toBeNull();
  });
});
