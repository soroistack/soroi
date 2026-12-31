import type { StoredFile } from "~/features/files/file-limits";
import { copyFromFiles } from "@soroi/ui";
import { FILE_TOO_BIG, MAX_FILE_BYTES } from "~/features/files/file-limits";

/** Uploads one file to the active workspace. The error message is ready to show. */
export async function uploadFile(file: File) {
  if (file.size > MAX_FILE_BYTES)
    throw new Error(`${file.name}: ${FILE_TOO_BIG}`);
  const body = new FormData();
  body.set("file", file);
  const response = await fetch("/api/files", { method: "POST", body });
  const result = (await response.json().catch(() => ({}))) as
    | StoredFile
    | { message?: string };
  if (!response.ok || !("url" in result))
    throw new Error(
      ("message" in result ? result.message : undefined) ??
        "The upload failed. Try again.",
    );
  return result;
}

/** Copies one file from Soroi Files to the active workspace. */
export function copyFile(fileId: string) {
  return copyFromFiles<StoredFile>({ fileId });
}
