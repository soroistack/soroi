import { describe, expect, it } from "vitest";

import { createTokenizer } from "./tokenizer";

const tokens = [
  "<pad>",
  "<eos>",
  "<bos>",
  "<unk>",
  "▁",
  "e",
  "i",
  "▁e",
  "▁ei",
  "<0xC3>",
  "<0xB5>",
];
const tokenizer = createTokenizer({
  tokens,
  // "▁ e" ranks before "▁e i", so "ei" becomes one token in two steps.
  merges: [
    [4, 5],
    [7, 6],
  ],
  bos: 2,
  eos: 1,
  unk: 3,
});

describe("createTokenizer", () => {
  it("joins pairs by merge rank", () => {
    expect(tokenizer.word("ei")).toEqual([8]);
  });

  it("stops when no merge is left", () => {
    expect(tokenizer.word("ie")).toEqual([4, 6, 5]);
  });

  it("writes an unknown character as its UTF-8 bytes", () => {
    expect(tokenizer.word("õ")).toEqual([4, 9, 10]);
  });

  it("uses unk for a byte the vocabulary lacks", () => {
    expect(tokenizer.word("a")).toEqual([4, 3]);
  });
});
