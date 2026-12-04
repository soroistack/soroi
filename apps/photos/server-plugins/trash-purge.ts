import { definePlugin } from "nitro";
import { purgeExpiredTrash } from "~/features/media/server/service";
import { db } from "~/platform/db";

const HOUR = 60 * 60 * 1000;

// Deletes trashed items past their time, a minute after start and then every hour.
export default definePlugin(() => {
  const purge = () =>
    purgeExpiredTrash(db)
      .then((count) => {
        if (count) console.info(`Trash: deleted ${count} expired items.`);
      })
      .catch((error: unknown) => console.error("Trash purge failed", error));
  setTimeout(purge, 60 * 1000).unref();
  setInterval(purge, HOUR).unref();
});
