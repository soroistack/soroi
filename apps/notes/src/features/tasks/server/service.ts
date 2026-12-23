import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import { taskSetting } from "~/features/tasks/server/schema";
import { DEFAULT_BACKLOG_DAYS } from "~/features/tasks/tasks";

export async function getTaskSettings(db: DbOrTx, userId: string) {
  const [row] = await db
    .select({ backlogDays: taskSetting.backlogDays })
    .from(taskSetting)
    .where(eq(taskSetting.userId, userId));
  return { backlogDays: row?.backlogDays ?? DEFAULT_BACKLOG_DAYS };
}

export async function setBacklogDays(
  db: DbOrTx,
  userId: string,
  backlogDays: number,
) {
  await db
    .insert(taskSetting)
    .values({ userId, backlogDays })
    .onConflictDoUpdate({
      target: taskSetting.userId,
      set: { backlogDays, updatedAt: new Date() },
    });
  return { backlogDays };
}
