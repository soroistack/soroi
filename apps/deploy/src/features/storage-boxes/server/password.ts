import { randomInt } from "node:crypto";

const LOWER = "abcdefghijkmnopqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SPECIAL = "-_+!=.";
const ALL = LOWER + UPPER + DIGITS + SPECIAL;

// A random password that meets Hetzner's Storage Box rules: upper, lower, digit and special characters.
export function generateStorageBoxPassword(length = 28) {
  const pick = (alphabet: string) =>
    alphabet.charAt(randomInt(alphabet.length));
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS), pick(SPECIAL)];
  while (chars.length < length) chars.push(pick(ALL));
  for (let index = chars.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [chars[index], chars[other]] = [chars[other] ?? "", chars[index] ?? ""];
  }
  return chars.join("");
}
