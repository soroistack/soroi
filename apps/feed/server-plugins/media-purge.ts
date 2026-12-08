import { definePlugin } from "nitro";
import { purgeUnusedMedia } from "~/features/media/server/purge";

const HOUR = 60 * 60 * 1000;

// Uploads that never became a post, and files of deleted posts, go after a day.
export default definePlugin(() => {
  const timer = setInterval(() => {
    purgeUnusedMedia().catch((error: unknown) =>
      console.error("Media purge failed", error),
    );
  }, HOUR);
  timer.unref();
});
