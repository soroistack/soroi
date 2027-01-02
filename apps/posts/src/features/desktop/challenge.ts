export function isChallenge(value: string) {
  return /^[\w-]{43}$/.test(value);
}
