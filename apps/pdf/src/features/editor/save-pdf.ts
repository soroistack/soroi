import type { EditPlan } from "~/features/editing/edit-plan";
import type { Source } from "~/features/editor/editor-context";
import { BASE } from "~/features/editing/edit-plan";

/**
 * Writes the plan into a new PDF in the browser. pdf-lib loads on first use. Returns the bytes and
 * the problems people should know about.
 */
export async function buildPdf(
  sources: Record<string, Source>,
  plan: EditPlan,
) {
  const { applyEdits, loadForEdit, savePdf } =
    await import("~/features/editing/apply-edits");
  const base = await loadForEdit(await sources[BASE]!.load());
  const others: Record<string, Awaited<ReturnType<typeof loadForEdit>>> = {};
  for (const id of new Set(plan.pages.map((ref) => ref.source))) {
    if (id !== BASE) others[id] = await loadForEdit(await sources[id]!.load());
  }
  const problems = await applyEdits(base, plan, others);
  return { bytes: await savePdf(base), problems };
}

export type Saved = { id: string; name: string; pageCount: number };

/** Uploads PDF bytes as a new PDF, or over the PDF `replace`. */
export async function uploadPdf(
  bytes: Uint8Array | Blob,
  target: { name: string } | { replace: string },
): Promise<Saved> {
  const params = new URLSearchParams(
    "replace" in target ? { replace: target.replace } : { name: target.name },
  );
  const response = await fetch(`/api/upload?${params}`, {
    method: "PUT",
    headers: { "content-type": "application/pdf" },
    body:
      bytes instanceof Blob
        ? bytes
        : new Blob([bytes as Uint8Array<ArrayBuffer>]),
  });
  const body = (await response.json().catch(() => ({}))) as Partial<Saved> & {
    message?: string;
  };
  if (!response.ok)
    throw new Error(body.message ?? "Saving failed. Try again.");
  return body as Saved;
}

function blobUrl(bytes: Uint8Array) {
  return URL.createObjectURL(
    new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }),
  );
}

export function downloadBytes(bytes: Uint8Array, name: string) {
  const url = blobUrl(bytes);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Prints through the browser's own PDF viewer in a hidden frame. */
export function printBytes(bytes: Uint8Array) {
  const url = blobUrl(bytes);
  const frame = document.createElement("iframe");
  frame.style.position = "fixed";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  frame.src = url;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  };
  document.body.append(frame);
}
