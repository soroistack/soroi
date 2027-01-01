// Emojis of one or more characters: with skin tones, joined families, flags and keycaps. Hermes cannot
// read the web's \p{RGI_Emoji}, which needs the "v" flag.
const EMOJI =
  /\p{Extended_Pictographic}(?:\u{fe0f}|[\u{1f3fb}-\u{1f3ff}])*(?:\u{200d}\p{Extended_Pictographic}(?:\u{fe0f}|[\u{1f3fb}-\u{1f3ff}])*)*|[\u{1f1e6}-\u{1f1ff}]{2}|[0-9#*]\u{fe0f}?\u{20e3}/gu;

/** How many emojis a text has when it has nothing else, 0 for only spaces, else null. */
export function countOnlyEmojis(text: string) {
  if (text.replace(EMOJI, "").trim()) return null;
  return text.match(EMOJI)?.length ?? 0;
}
