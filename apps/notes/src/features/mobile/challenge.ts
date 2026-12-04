/** A PKCE S256 challenge: 32 bytes of SHA-256 in base64url. */
export function isChallenge(value: string) {
  return /^[\w-]{43}$/.test(value);
}
