const CLEAR_AFTER_MS = 30_000;

// Copies a secret and clears the clipboard after 30 s, but only if it still holds that secret.
// Browsers that block reading the clipboard keep it as it is.
export async function copySecret(value: string) {
  await navigator.clipboard.writeText(value);
  setTimeout(async () => {
    try {
      if ((await navigator.clipboard.readText()) === value) {
        await navigator.clipboard.writeText("");
      }
    } catch {
      // No read permission: leave the clipboard alone.
    }
  }, CLEAR_AFTER_MS);
}
