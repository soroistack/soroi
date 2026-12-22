import { describe, expect, it } from "vitest";
import { applyOp, blankSlide, DEFAULT_LOOK } from "~/features/decks/deck";
import { checkDeck, checkSlide } from "~/features/decks/rules";
import { chartToText, textToChart } from "~/features/editor/text-format";

const levels = (notes: { level: string }[]) => notes.map((note) => note.level);

describe("rule checks", () => {
  it("passes a clean chart slide", () => {
    const slide = blankSlide("chart");
    if (slide.kind !== "chart") throw new Error();
    slide.title = "Repeat customers doubled after reminders went out";
    slide.source = "Bookings 2026";
    slide.chart = {
      ...slide.chart,
      labels: ["Jan", "Feb", "Mar"],
      series: [{ name: "", values: [41, 57, 83] }],
      highlight: "Mar",
    };
    expect(checkSlide(slide)).toEqual([]);
  });

  it("blocks charts that would break the layout", () => {
    const slide = blankSlide("chart");
    if (slide.kind !== "chart") throw new Error();
    slide.chart = {
      ...slide.chart,
      type: "bar",
      labels: ["a", "b", "c", "d", "e", "f", "g"],
      series: [{ name: "", values: [1, 2, 3] }],
    };
    const texts = checkSlide(slide)
      .filter((note) => note.level === "block")
      .map((note) => note.text);
    expect(texts).toContain("Every series needs 7 values, one per label.");
    expect(texts).toContain("7 bars. Use at most 6, or a line chart.");
  });

  it("blocks thank-you endings and emoji, and only advises on filler", () => {
    const close = { ...blankSlide("close"), title: "Thank you!" };
    expect(levels(checkSlide(close))).toContain("block");
    const point = {
      ...blankSlide("point"),
      title: "We leverage the new depot in Viimsi 🚀",
    };
    expect(
      checkSlide(point)
        .map((note) => note.level)
        .sort(),
    ).toEqual(["advice", "block"]);
  });

  it("advises on the deck's opening and ending", () => {
    const slides = ["point", "point", "statement", "numbers"].map((kind) =>
      blankSlide(kind as "point"),
    );
    const texts = checkDeck(slides).map((note) => note.text);
    expect(texts).toContain("Start with a cover slide.");
  });
});

describe("deck ops", () => {
  it("inserts, replaces, reorders and deletes slides", () => {
    const a = blankSlide("cover", "a");
    const b = blankSlide("point", "b");
    const c = blankSlide("close", "c");
    let state = { slides: [a, c], look: DEFAULT_LOOK };
    state = applyOp(state, { type: "put", slide: b, after: "a" });
    expect(state.slides.map((slide) => slide.id)).toEqual(["a", "b", "c"]);
    state = applyOp(state, { type: "put", slide: { ...b, notes: "hi" } });
    expect(state.slides[1]?.notes).toBe("hi");
    // An id the sender did not know about stays, at the end.
    state = applyOp(state, { type: "order", ids: ["c", "a"] });
    expect(state.slides.map((slide) => slide.id)).toEqual(["c", "a", "b"]);
    state = applyOp(state, { type: "delete", id: "a" });
    expect(state.slides.map((slide) => slide.id)).toEqual(["c", "b"]);
  });
});

describe("chart data typed as text", () => {
  it("reads series names, labels and numbers with spaces", () => {
    const chart = textToChart(
      "| 2025 | 2026\nJan | 1 240 | 1 310,5\nFeb | 980 | x",
    );
    expect(chart).toEqual({
      labels: ["Jan", "Feb"],
      series: [
        { name: "2025", values: [1240, 980] },
        { name: "2026", values: [1310.5, 0] },
      ],
    });
    expect(textToChart(chartToText(chart))).toEqual(chart);
  });
});
