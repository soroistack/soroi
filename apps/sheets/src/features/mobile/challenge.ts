import { isLocal } from "@soroi/suite/urls";

const APP = "soroisheets://connect";
// Expo Go and Expo web on this computer, for a local server only. PKCE does not help here: whoever
// makes the sign-in link holds the verifier, so in production such an address could send the code
// to a stranger.
const DEVELOPMENT =
  /^(exp:\/\/[\w.:-]+\/--\/connect|http:\/\/localhost:\d{2,5}\/connect)$/;

/** Where the connect page sends the one-time code. Anything else falls back to the app's scheme. */
export function appRedirect(value: string, domain: string) {
  return isLocal(domain) && DEVELOPMENT.test(value) ? value : APP;
}

/** A PKCE S256 challenge: 32 bytes of SHA-256 in base64url. */
export function isChallenge(value: string) {
  return /^[\w-]{43}$/.test(value);
}
