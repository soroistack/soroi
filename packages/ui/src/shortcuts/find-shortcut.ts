type KeyLike = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

/** True for Ctrl+F, and ⌘F on a Mac. */
export function isFindShortcut(e: KeyLike) {
  return (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "f";
}

/** Focuses a search field and selects its text. Returns false when there is no field. */
export function focusFindField(field: HTMLInputElement | HTMLTextAreaElement | null | undefined) {
  if (!field) return false;
  field.focus();
  field.select();
  return true;
}
