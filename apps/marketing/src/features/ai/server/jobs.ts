import type { Brief } from "~/features/ai/server/generator";
import type { CopyInput } from "~/features/copies/copy";
import type { PostJob } from "~/features/posts/post-job";
import type { PostDetail } from "~/features/posts/server/service";
import type { DbOrTx } from "~/platform/db";
import { generator } from "~/features/ai/server/generator";
import {
  addCopies,
  addDesigns,
  claimJob,
  finishJob,
} from "~/features/posts/server/service";

function briefOf(detail: PostDetail): Brief {
  const { title, brand, brief, link } = detail.post;
  return { title, brand, brief, link };
}

function copyOf(row: CopyInput) {
  return { headline: row.headline, body: row.body, cta: row.cta };
}

// AI calls take tens of seconds, so they run after the request returns. The page polls `post.job`.
// Returns null when another job runs on the post. `done` is for tests and scripts.
// The promise sits in an object: returned bare from an async function, the caller would await the whole job.
async function run(
  db: DbOrTx,
  postId: string,
  job: PostJob,
  work: () => Promise<void>,
): Promise<{ done: Promise<void> } | null> {
  if (!(await claimJob(db, postId, job))) return null;
  const done = work().then(
    () => finishJob(db, postId, null),
    async (error: unknown) => {
      console.error(`AI job ${job} failed for post ${postId}`, error);
      await finishJob(
        db,
        postId,
        error instanceof Error ? error.message : "The AI failed. Try again.",
      );
    },
  );
  return { done };
}

export function generateFirstRound(db: DbOrTx, detail: PostDetail) {
  return run(db, detail.post.id, "designs", async () => {
    const result = await generator().start(briefOf(detail));
    await addDesigns(db, detail.post.id, result.designs);
    await addCopies(db, detail.post.id, result.copies);
  });
}

export function iterateDesign(
  db: DbOrTx,
  detail: PostDetail,
  designId: string,
  instruction: string,
) {
  const base = detail.designs.find((item) => item.id === designId);
  if (!base) return Promise.resolve(null);
  const shown =
    detail.copies.find((item) => item.id === detail.post.pickedCopyId) ??
    detail.copies[0] ??
    null;
  return run(db, detail.post.id, "iterate", async () => {
    const specs = await generator().iterate({
      brief: briefOf(detail),
      base: base.spec,
      copy: shown ? copyOf(shown) : null,
      instruction,
    });
    await addDesigns(db, detail.post.id, specs, {
      parentId: base.id,
      instruction,
    });
  });
}

export function writeMoreCopies(
  db: DbOrTx,
  detail: PostDetail,
  instruction: string,
) {
  return run(db, detail.post.id, "copies", async () => {
    const copies = await generator().copies({
      brief: briefOf(detail),
      existing: detail.copies.map(copyOf),
      instruction,
    });
    await addCopies(db, detail.post.id, copies);
  });
}
