import { isLocal } from "@soroi/suite/urls";

// Where the phone app waits for the code: its own scheme, or Expo Go with a local server. PKCE does
// not help here: whoever makes the sign-in link holds the verifier, so in production an Expo Go
// address could send the code to a stranger.
export function isPhoneRedirect(value: string, domain: string) {
  return (
    value === "soroisecrets://connect" ||
    (isLocal(domain) && /^exp:\/\/[\w.-]+(:\d{1,5})?\/--\/connect$/.test(value))
  );
}
