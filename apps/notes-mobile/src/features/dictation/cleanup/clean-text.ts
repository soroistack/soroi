import type { Tokenizer } from "./tokenizer";
import { chunks, keepWords } from "./edit";

/** Runs the model on one chunk: token ids in, delete probability per token out. */
export type RunModel = (ids: number[]) => Promise<number[]>;

/** The dictated text without filler words, restarts and corrected words. */
export async function cleanText(
  text: string,
  tokenizer: Tokenizer,
  run: RunModel,
): Promise<string> {
  const words = text.split(/\s+/).filter(Boolean);
  const parts: string[] = [];
  for (const chunk of chunks(words)) {
    const ids = [tokenizer.bos];
    // The first token of each word carries the word's answer.
    const firsts: number[] = [];
    for (const word of chunk) {
      firsts.push(ids.length);
      ids.push(...tokenizer.word(word));
    }
    ids.push(tokenizer.eos);
    const probs = await run(ids);
    parts.push(
      keepWords(
        chunk,
        firsts.map((index) => probs[index] ?? 0),
      ),
    );
  }
  return parts.join(" ");
}
