import { ne } from "drizzle-orm";
import { linkedList } from "~/features/linked/server/merge-requests";
import { syncLinked } from "~/features/linked/server/sync";
import { repos } from "~/features/repos/server/schema";
import { repoById } from "~/features/repos/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

let syncing = false;

// Fetches every linked repo one at a time, on the mirror timer, and refreshes its open pull requests.
// A slow round skips the next tick.
async function syncAll() {
  if (syncing) return;
  syncing = true;
  try {
    const list = await db
      .select({ id: repos.id })
      .from(repos)
      .where(ne(repos.linkProvider, ""));
    for (const { id } of list) {
      const repo = await repoById(id);
      if (!repo) continue;
      await syncLinked(repo);
      await linkedList(repo, null);
    }
  } finally {
    syncing = false;
  }
}

export function startLinkedSync() {
  const timer = setInterval(() => {
    syncAll().catch((error: unknown) =>
      console.error("sync linked repos", error),
    );
  }, env.PLAINGIT_MIRROR_INTERVAL * 1000);
  timer.unref();
}
