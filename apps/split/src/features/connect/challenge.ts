// The app's own scheme, or Expo Go's while developing. Both are useless to a thief: the code needs the verifier.
const REDIRECT = /^(soroisplit:\/\/connect|exp:\/\/[\w.:-]+\/--\/connect)$/;

/** Where the connect page sends the one-time code. Anything else falls back to the app's scheme. */
export function appRedirect(value: string) {
  return REDIRECT.test(value) ? value : "soroisplit://connect";
}

/** A PKCE S256 challenge: 32 bytes of SHA-256 in base64url. */
export function isChallenge(value: string) {
  return /^[\w-]{43}$/.test(value);
}

/** The port the desktop app listens on for the code, or 0 when it is not a usable one. */
export function desktopPort(value: unknown) {
  const port = Number(value);
  return Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : 0;
}

// The desktop app waits on the same computer. Only 127.0.0.1 is allowed, so the code never leaves it.
export function desktopRedirect(port: number) {
  return `http://127.0.0.1:${port}/callback`;
}
