// A meeting code like "kfw-qmzt-hra": 10 letters, about 46 bits. The link is the only key to a
// meeting, so codes are random and hard to guess. No l, so codes read well aloud and on screen.
const LETTERS = "abcdefghijkmnopqrstuvwxyz";

export const CODE_PATTERN = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;

export function newMeetingCode(random: (count: number) => Uint8Array) {
  const letters: string[] = [];
  // Rejection sampling keeps every letter equally likely: 250 = 10 × 25.
  while (letters.length < 10) {
    for (const byte of random(16)) {
      if (byte < 250 && letters.length < 10) letters.push(LETTERS[byte % 25]!);
    }
  }
  const text = letters.join("");
  return `${text.slice(0, 3)}-${text.slice(3, 7)}-${text.slice(7)}`;
}

// Takes a code or a full link and returns the code, or null. People paste either.
export function codeFromInput(input: string) {
  const text = input.trim().toLowerCase();
  const last = text.split(/[/?#]/).filter(Boolean);
  for (const part of [text, ...last.reverse()]) {
    const plain = part.replace(/[^a-z]/g, "");
    if (CODE_PATTERN.test(part)) return part;
    if (plain.length === 10 && part.length <= 12)
      return `${plain.slice(0, 3)}-${plain.slice(3, 7)}-${plain.slice(7)}`;
  }
  return null;
}
