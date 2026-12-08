import { and, isNull, lt } from "drizzle-orm";
import { media } from "~/features/media/server/schema";
import { removeMediaFiles } from "~/features/media/server/storage";
import { db } from "~/platform/db";

const DAY = 24 * 60 * 60 * 1000;

export async function purgeUnusedMedia(now = new Date()) {
  const gone = await db
    .delete(media)
    .where(
      and(
        isNull(media.postId),
        lt(media.createdAt, new Date(now.getTime() - DAY)),
      ),
    )
    .returning({ id: media.id });
  for (const row of gone) await removeMediaFiles(row.id);
  return gone.length;
}
