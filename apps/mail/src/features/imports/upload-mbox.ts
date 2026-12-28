import { PART_BYTES } from "~/features/imports/part-size";

// Uploads of this tab. They go on when the person opens another page of Mail.
const active = new Set<string>();

export const isUploading = (id: string) => active.has(id);

const TRIES = 5;

async function putPart(box: number, id: string, part: number, bytes: Blob) {
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(
      `/api/import-part?${new URLSearchParams({ box: String(box), import: id, part: String(part) })}`,
      {
        method: "PUT",
        headers: { "content-type": "application/octet-stream" },
        body: bytes,
      },
    ).catch(() => null);
    if (response?.ok) return;
    if (response && response.status < 500) {
      const answer = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      throw new Error(answer?.message ?? "The upload stopped.");
    }
    if (attempt === TRIES)
      throw new Error("The upload stopped. Pick the same file to go on.");
    await new Promise((done) => setTimeout(done, attempt * 2000));
  }
}

export async function uploadMbox(
  box: number,
  file: File,
  started: { id: string; parts: number },
  onPart: () => void,
) {
  if (active.has(started.id)) return;
  active.add(started.id);
  try {
    for (let part = started.parts; part * PART_BYTES < file.size; part += 1) {
      await putPart(
        box,
        started.id,
        part,
        file.slice(part * PART_BYTES, (part + 1) * PART_BYTES),
      );
      onPart();
    }
  } finally {
    active.delete(started.id);
    onPart();
  }
}
