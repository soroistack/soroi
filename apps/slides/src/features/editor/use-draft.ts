import { useState } from "react";

/**
 * Text for a structured value, like a list typed one item per line. The text stays as typed
 * while it means the same value, and follows the value when it changes from elsewhere.
 */
export function useDraft<T>(
  value: T,
  toText: (value: T) => string,
  fromText: (text: string) => T,
) {
  const key = JSON.stringify(value);
  const [draft, setDraft] = useState(() => toText(value));
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    setSeen(key);
    if (JSON.stringify(fromText(draft)) !== key) setDraft(toText(value));
  }
  return [draft, setDraft] as const;
}
