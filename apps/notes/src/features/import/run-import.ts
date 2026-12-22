import type { SkippedItem } from "@soroi/ui";
import type { PlannedPage } from "~/features/import/plan-pages";
import { uploadImage } from "~/features/files/upload-image";
import { CREATE_BATCH, FILL_BATCH } from "~/features/import/import-input";
import { localImages, withImageUrls } from "~/features/import/plan-pages";
import { trpcClient } from "~/platform/trpc-client";

const MAX_BATCH_LENGTH = 2_000_000;

export async function runImport(
  pages: PlannedPage[],
  images: Map<string, File>,
  onProgress: (done: number) => void,
) {
  const failed: SkippedItem[] = [];
  const created = pages.filter((page) => page.isNew);
  for (let at = 0; at < created.length; at += CREATE_BATCH)
    await trpcClient.import.create.mutate({
      pages: created
        .slice(at, at + CREATE_BATCH)
        .map(({ id, importId, title, modifiedAt }) => ({
          id,
          importId,
          title,
          modifiedAt,
        })),
    });

  const urls = new Map<string, string>();
  let done = 0;
  let batch: Pick<PlannedPage, "id" | "title" | "doc">[] = [];
  let length = 0;
  async function send() {
    if (batch.length === 0) return;
    const left = await trpcClient.import.fill.mutate({ pages: batch });
    for (const id of left)
      failed.push({
        name: batch.find((page) => page.id === id)!.title,
        reason: "changed here during the import",
      });
    done += batch.length;
    batch = [];
    length = 0;
    onProgress(done);
  }

  for (const page of pages) {
    for (const path of new Set(localImages(page.doc))) {
      if (urls.has(path)) continue;
      try {
        urls.set(path, await uploadImage(images.get(path)!, page.id));
      } catch (error) {
        failed.push({
          name: path,
          reason: error instanceof Error ? error.message : "was not uploaded",
        });
      }
    }
    const doc = withImageUrls(page.doc, urls);
    const size = JSON.stringify(doc).length;
    if (batch.length === FILL_BATCH || length + size > MAX_BATCH_LENGTH)
      await send();
    batch.push({ id: page.id, title: page.title, doc });
    length += size;
  }
  await send();
  return failed;
}
