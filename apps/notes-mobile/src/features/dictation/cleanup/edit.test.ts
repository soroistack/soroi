import { describe, expect, it } from "vitest";

import { chunks, keepWords } from "./edit";

const words = (text: string) => text.split(" ");
const marked = (text: string) => {
  const parts = words(text);
  return {
    words: parts.map((w) => w.replace(/^\[|\]$/g, "")),
    probs: parts.map((w) => (w.startsWith("[") ? 0.9 : 0.1)),
  };
};
const keep = (text: string) => {
  const { words: heard, probs } = marked(text);
  return keepWords(heard, probs);
};

describe("keepWords", () => {
  it("drops a filler", () => {
    expect(keep("Buy milk and [um,] bread.")).toBe("Buy milk and bread.");
  });

  it("keeps the corrected value only", () => {
    expect(keep("Kohtume [teisipäeval,] [ei,] kolmapäeval.")).toBe(
      "Kohtume kolmapäeval.",
    );
  });

  it("passes the capital on when the sentence start goes", () => {
    expect(keep("Done. [Um,] next we test.")).toBe("Done. Next we test.");
    expect(keep("[Öö,] ostame piima.")).toBe("Ostame piima.");
  });

  it("passes the full stop back when the sentence end goes", () => {
    expect(keep("Call him tomorrow, [um.] Then lunch.")).toBe(
      "Call him tomorrow. Then lunch.",
    );
  });

  it("keeps everything when the model would delete it all", () => {
    expect(keep("[um] [uh]")).toBe("um uh");
  });

  it("keeps everything when the model would delete most of it", () => {
    expect(keep("[a] [b] [c] [d] e")).toBe("a b c d e");
  });

  it("does not change the words it gets", () => {
    const heard = words("[Um,] okay then");
    const copy = [...heard];
    keepWords(heard, [0.9, 0.1, 0.1]);
    expect(heard).toEqual(copy);
  });
});

describe("chunks", () => {
  it("keeps short text in one chunk", () => {
    expect(chunks(words("one. two three."))).toEqual([
      words("one. two three."),
    ]);
  });

  it("splits long text at sentence ends", () => {
    const sentence = Array.from({ length: 25 }, (_, i) => `w${i}`);
    sentence[24] += ".";
    const parts = chunks([...sentence, ...sentence, ...sentence]);
    expect(parts.map((p) => p.length)).toEqual([50, 25]);
  });

  it("splits a sentence that never ends", () => {
    const parts = chunks(Array.from({ length: 130 }, (_, i) => `w${i}`));
    expect(parts.map((p) => p.length)).toEqual([60, 60, 10]);
  });
});
