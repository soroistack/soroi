import { getStringAsync, setStringAsync } from "expo-clipboard";

const CLEAR_AFTER_MS = 30_000;

/** Copies a code and clears the clipboard after 30 s, unless it holds something else by then. */
export async function copyCode(code: string) {
  await setStringAsync(code);
  setTimeout(() => {
    void getStringAsync()
      .then((current) => (current === code ? setStringAsync("") : undefined))
      .catch(() => undefined);
  }, CLEAR_AFTER_MS);
}
