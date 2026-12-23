/** The cleanup model's vocabulary: tokens by id and BPE merges as id pairs, lowest rank first. */
export type TokenizerFile = {
  tokens: string[];
  merges: [number, number][];
  bos: number;
  eos: number;
  unk: number;
};

export type Tokenizer = {
  /** Token ids for each word, in the model's word-split mode (each word starts with "▁"). */
  word: (word: string) => number[];
  bos: number;
  eos: number;
};

const BYTES = Array.from(
  { length: 256 },
  (_, b) => `<0x${b.toString(16).toUpperCase().padStart(2, "0")}>`,
);

// Same steps as the Hugging Face BPE model the tagger was trained with: each character is a
// token or its UTF-8 bytes, then the pair with the lowest merge rank joins until none is left.
export function createTokenizer(file: TokenizerFile): Tokenizer {
  const ids = new Map(file.tokens.map((token, id) => [token, id]));
  const ranks = new Map<string, { rank: number; id: number }>();
  file.merges.forEach(([a, b], rank) => {
    const id = ids.get(file.tokens[a]! + file.tokens[b]!);
    if (id !== undefined) ranks.set(`${a} ${b}`, { rank, id });
  });
  const encoder = new TextEncoder();

  function word(text: string): number[] {
    const symbols: number[] = [];
    for (const char of `▁${text.replaceAll(" ", "▁")}`) {
      const id = ids.get(char);
      if (id !== undefined) {
        symbols.push(id);
        continue;
      }
      for (const byte of encoder.encode(char)) {
        symbols.push(ids.get(BYTES[byte]!) ?? file.unk);
      }
    }
    for (;;) {
      let best = -1;
      let merge: { rank: number; id: number } | undefined;
      for (let i = 0; i < symbols.length - 1; i++) {
        const next = ranks.get(`${symbols[i]} ${symbols[i + 1]}`);
        if (next && (!merge || next.rank < merge.rank)) {
          merge = next;
          best = i;
        }
      }
      if (!merge) return symbols;
      symbols.splice(best, 2, merge.id);
    }
  }

  return { word, bos: file.bos, eos: file.eos };
}
