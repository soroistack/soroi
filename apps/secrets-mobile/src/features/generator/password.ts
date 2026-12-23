import { randomBytes } from "@noble/hashes/utils.js";

const LOWER = "abcdefghijkmnpqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "-_.!@#%+=";

// Uniform picks by rejection sampling. Look-alike characters (0 O 1 l I) are left out.
function pick(alphabet: string, random = randomBytes) {
  const limit = 256 - (256 % alphabet.length);
  for (;;) {
    const byte = random(1)[0]!;
    if (byte < limit) return alphabet[byte % alphabet.length]!;
  }
}

/** A password with at least one character of each class. */
export function generatePassword(length = 24, symbols = true) {
  const classes = [LOWER, UPPER, DIGITS, ...(symbols ? [SYMBOLS] : [])];
  const all = classes.join("");
  const chars = classes.map((alphabet) => pick(alphabet));
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const limit = 256 - (256 % (i + 1));
    let byte = randomBytes(1)[0]!;
    while (byte >= limit) byte = randomBytes(1)[0]!;
    const j = byte % (i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}
