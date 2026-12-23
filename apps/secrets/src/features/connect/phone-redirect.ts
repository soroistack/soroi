// Where the phone app waits for the code: its own scheme in a build, Expo Go while developing.
export function isPhoneRedirect(value: string) {
  return (
    value === "soroisecrets://connect" ||
    /^exp:\/\/[\w.-]+(:\d{1,5})?\/--\/connect$/.test(value)
  );
}
