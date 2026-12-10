import { PDFDocument } from "pdf-lib";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import {
  applyEdits,
  loadForEdit,
  savePdf,
} from "~/features/editing/apply-edits";
import {
  BASE,
  emptyPlan,
  pageKey,
  parsePageList,
} from "~/features/editing/edit-plan";
import { findText, pageText, textItems } from "~/features/editing/page-text";
import { samplePdf } from "~/features/pdfs/server/test-data";

// A 1 x 1 red PNG, like a tiny signature.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

async function textOf(bytes: Uint8Array) {
  const doc = await getDocumentProxy(bytes.slice());
  const out: string[] = [];
  for (let number = 1; number <= doc.numPages; number += 1)
    out.push(
      pageText(textItems(await (await doc.getPage(number)).getTextContent())),
    );
  return out;
}

describe("applyEdits", () => {
  it("merges, reorders, rotates and draws every kind of markup", async () => {
    const base = await loadForEdit(await samplePdf(2));
    const other = await loadForEdit(await samplePdf(1));
    const plan = emptyPlan(2);
    plan.pages = [
      { source: "other", index: 0, rotate: 0 },
      { source: BASE, index: 1, rotate: 90 },
    ];
    plan.markups = [
      {
        id: "a",
        kind: "highlight",
        page: pageKey(BASE, 1),
        rects: [[70, 750, 100, 20]],
        color: "#ffd400",
      },
      {
        id: "b",
        kind: "ink",
        page: pageKey("other", 0),
        points: [
          [10, 10],
          [50, 50],
        ],
        color: "#d93025",
        width: 2,
      },
      {
        id: "c",
        kind: "text",
        page: pageKey(BASE, 1),
        x: 72,
        y: 700,
        text: "Signed\nToday",
        size: 12,
        color: "#202124",
        rotate: 90,
      },
      {
        id: "d",
        kind: "note",
        page: pageKey("other", 0),
        x: 20,
        y: 800,
        text: "Look",
      },
      {
        id: "e",
        kind: "image",
        page: pageKey(BASE, 1),
        x: 300,
        y: 100,
        width: 100,
        height: 40,
        png: PNG,
        rotate: 0,
      },
      {
        id: "f",
        kind: "text",
        page: pageKey(BASE, 0),
        x: 72,
        y: 600,
        text: "Deleted page",
        size: 12,
        color: "#000000",
        rotate: 0,
      },
    ];
    plan.fields = { name: "Jüri Õun" };
    const problems = await applyEdits(base, plan, { other });
    expect(problems).toEqual([]);
    const bytes = await savePdf(base);
    const saved = await PDFDocument.load(bytes);
    expect(saved.getPageCount()).toBe(2);
    expect(saved.getPage(1).getRotation().angle).toBe(90);
    const texts = await textOf(bytes);
    expect(texts[0]).toContain("Page 1 says hello");
    expect(texts[1]).toContain("Page 2 says hello");
    expect(texts[1]).toContain("Signed");
    expect(texts.join(" ")).not.toContain("Deleted page");
  });

  it("refuses to remove every page", async () => {
    const base = await loadForEdit(await samplePdf(1));
    await expect(
      applyEdits(base, { ...emptyPlan(1), pages: [] }),
    ).rejects.toThrow(/at least one page/);
  });
});

describe("page lists and text search", () => {
  it("reads page numbers and ranges", () => {
    expect(parsePageList("1-3, 5", 5)).toEqual([0, 1, 2, 4]);
    expect(parsePageList("3-1", 5)).toEqual([2, 1, 0]);
    expect(parsePageList("6", 5)).toMatch(/pages 1 to 5/);
    expect(parsePageList("a", 5)).toMatch(/not a page/);
  });

  it("finds text across items, ignoring case", () => {
    const items = [
      {
        str: "Hello ",
        transform: [12, 0, 0, 12, 100, 500],
        width: 36,
        height: 12,
      },
      {
        str: "World",
        transform: [12, 0, 0, 12, 136, 500],
        width: 30,
        height: 12,
        hasEOL: true,
      },
    ];
    const found = findText(items, "o w");
    expect(found).toHaveLength(1);
    expect(found[0]).toHaveLength(2);
    expect(found[0]![0]![0]).toBeCloseTo(124);
    expect(findText(items, "nothing")).toEqual([]);
  });
});
