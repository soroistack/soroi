import type { BackgroundJob } from "~/platform/background-jobs";
import { actionPollerJob } from "~/features/operations/server/action-poller-job";

// Every in-process background job. Each feature adds its job here.
export const backgroundJobs: BackgroundJob[] = [actionPollerJob];
