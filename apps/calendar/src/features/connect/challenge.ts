// The app's own scheme, or Expo Go's while developing. Both are useless to a thief: the code needs the verifier.
const REDIRECT = /^(soroicalendar:\/\/connect|exp:\/\/[\w.:-]+\/--\/connect)$/;

/** Where the connect page sends the one-time code. Anything else falls back to the app's scheme. */
export function appRedirect(value: string) {
  return REDIRECT.test(value) ? value : "soroicalendar://connect";
}

/** A PKCE S256 challenge: 32 bytes of SHA-256 in base64url. */
export function isChallenge(value: string) {
  return /^[\w-]{43}$/.test(value);
}
