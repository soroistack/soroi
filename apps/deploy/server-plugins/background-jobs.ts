import { definePlugin } from "nitro";
import { createJobRunRecorder } from "~/features/admin/server/job-runs";
import { startBackgroundJobs } from "~/platform/background-jobs";
import { db } from "~/platform/db";
import { backgroundJobs } from "~/platform/jobs";

export default definePlugin(() => {
  const stop = startBackgroundJobs(backgroundJobs, {
    onRun: createJobRunRecorder(db),
  });
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
});
