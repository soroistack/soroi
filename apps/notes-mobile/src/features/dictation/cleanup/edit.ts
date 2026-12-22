/** Above this delete probability a word goes. */
export const THRESHOLD = 0.5;
// The model saw up to 40 words per example; longer runs split at sentence ends.
const CHUNK_WORDS = 60;

const SENTENCE_END = /[.!?…]["')\]]*$/;
const TRAILING = /[.,!?;:…]+$/;

/** Words of a dictation in chunks the model can read, split at sentence ends where possible. */
export function chunks(words: string[]): string[][] {
  const out: string[][] = [];
  let current: string[] = [];
  let sentence: string[] = [];
  const add = () => {
    if (current.length + sentence.length > CHUNK_WORDS && current.length) {
      out.push(current);
      current = [];
    }
    current.push(...sentence);
    sentence = [];
  };
  for (const word of words) {
    sentence.push(word);
    if (SENTENCE_END.test(word) || sentence.length >= CHUNK_WORDS) add();
  }
  add();
  if (current.length) out.push(current);
  return out;
}

function capitalize(word: string) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * The words the model keeps, joined. A deleted run that started a sentence passes its capital
 * to the next word, and one that ended a sentence passes its full stop to the word before.
 * Returns the words unchanged when the model would delete everything or most of the text.
 */
export function keepWords(heard: string[], deleteProbs: number[]): string {
  const words = [...heard];
  const remove = words.map((_, i) => (deleteProbs[i] ?? 0) > THRESHOLD);
  const removed = remove.filter(Boolean).length;
  if (
    removed === words.length ||
    (removed > 3 && removed > words.length * 0.6)
  ) {
    return words.join(" ");
  }
  const kept: string[] = [];
  let i = 0;
  while (i < words.length) {
    if (!remove[i]) {
      kept.push(words[i]!);
      i++;
      continue;
    }
    const start = i;
    while (i < words.length && remove[i]) i++;
    const first = words[start]!;
    const last = words[i - 1]!;
    const atSentenceStart =
      kept.length === 0 || SENTENCE_END.test(kept.at(-1)!);
    if (atSentenceStart && /^\p{Lu}/u.test(first) && i < words.length) {
      words[i] = capitalize(words[i]!);
    }
    const end = last.match(/[.!?…]+$/)?.[0];
    if (end && kept.length && !SENTENCE_END.test(kept.at(-1)!)) {
      kept[kept.length - 1] = kept.at(-1)!.replace(TRAILING, "") + end;
    }
  }
  return kept.join(" ");
}
