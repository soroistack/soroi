import type { Signature } from "~/features/editor/editor-context";

const STORE = "soroi-pdf-signature";

/** The last signature on this computer, so people sign the next PDF with one click. */
export function lastSignature(): Signature | null {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORE) ?? "null",
    ) as Signature | null;
    return saved?.png?.startsWith("data:image/png") ? saved : null;
  } catch {
    return null;
  }
}

export function rememberSignature(signature: Signature) {
  localStorage.setItem(STORE, JSON.stringify(signature));
}
