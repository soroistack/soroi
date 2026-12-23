// Street words that people shorten. Both the index and the query use the short form,
// so "pärnu maantee" and "parnu mnt" find the same street.
const SHORT_FORMS: [RegExp, string][] = [
  [/\bmaantee\b/g, "mnt"],
  [/\btanav\b/g, "tn"],
  [/\bpuiestee\b/g, "pst"],
  [/\bvaljak\b/g, "vk"],
  [/\bstreet\b/g, "st"],
];

/** Lower case, no diacritics (õ, ä, ö, ü, š, ž), short street words, single spaces. */
export function normalizeSearch(text: string): string {
  let out = text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  for (const [long, short] of SHORT_FORMS) out = out.replace(long, short);
  return out;
}
