import type { DocNode } from "~/features/doc/doc";
import { describe, expect, it } from "vitest";
import { normalize } from "~/features/doc/doc";
import {
  addImage,
  partsDoc,
  plainParts,
  removeImage,
} from "~/features/doc/plain";

const p = (text?: string): DocNode =>
  text
    ? { type: "paragraph", content: [{ type: "text", text }] }
    : { type: "paragraph" };
const img = (src: string): DocNode => ({
  type: "image",
  attrs: { src, alt: "Cat" },
});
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
    expect(plainParts({ type: "doc" })).toEqual([{ kind: "text", text: "" }]);
    expect(normalize(roundTrip({ type: "doc" }))).toEqual(
      normalize({ type: "doc" }),
    );
  });

  it("adds a photo after a text part and removes it again", () => {
    const parts = plainParts({ type: "doc", content: [p("Hi")] })!;
    const added = addImage(parts, 0, "local:x");
    expect(partsDoc(added).content).toEqual([
      p("Hi"),
      { type: "image", attrs: { src: "local:x" } },
    ]);
    const image = added.find((x) => x.kind === "image")!;
    expect(partsDoc(removeImage(added, image.key as string)).content).toEqual([
      p("Hi"),
    ]);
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
