// The app's own scheme, Expo Go's, or Expo web on this computer while developing. All are useless to
// a thief: the code needs the verifier, which only the app that started sign-in holds.
const REDIRECT =
  /^(soroisheets:\/\/connect|exp:\/\/[\w.:-]+\/--\/connect|http:\/\/localhost:\d{2,5}\/connect)$/;

/** Where the connect page sends the one-time code. Anything else falls back to the app's scheme. */
export function appRedirect(value: string) {
  return REDIRECT.test(value) ? value : "soroisheets://connect";
}

/** A PKCE S256 challenge: 32 bytes of SHA-256 in base64url. */
export function isChallenge(value: string) {
  return /^[\w-]{43}$/.test(value);
}
