const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_.";

// Rejection sampling keeps every character equally likely.
export function generatePassword(length = 24) {
  const out: string[] = [];
  const limit = 256 - (256 % ALPHABET.length);
  while (out.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (byte < limit && out.length < length)
        out.push(ALPHABET[byte % ALPHABET.length]!);
    }
  }
  return out.join("");
}
