import { definePlugin } from "nitro";
import { startBackgroundJobs } from "~/platform/background-jobs";
import { backgroundJobs } from "~/platform/jobs";

export default definePlugin(() => {
  const stop = startBackgroundJobs(backgroundJobs);
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
});
