/**
 * Where the connect page sends the one-time code. Only the app's own scheme. An Expo Go address
 * (`exp://host/…`) would let anyone send a link with their own challenge and get the code, and
 * with it the person's locations.
 */
export const APP_REDIRECT = "soroifind://connect";

/** A PKCE S256 challenge: 32 bytes of SHA-256 in base64url. */
export function isChallenge(value: string) {
  return /^[\w-]{43}$/.test(value);
}
