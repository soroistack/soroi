import type { BackgroundJob } from "~/platform/background-jobs";
import { sharedPostgresBackupJob } from "~/features/app-databases/server/app-database-jobs";
import { appLogsPruneJob } from "~/features/app-logs/server/app-logs-jobs";
import {
  appAgentSilenceJob,
  appDeployWatchdogJob,
  appDomainCheckJob,
  appMetricsPruneJob,
  appMovesJob,
  appUptimeCheckJob,
} from "~/features/apps/server/app-background-jobs";
import { backupAccountPurgeJob } from "~/features/backup-boxes/server/backup-box-jobs";
import { mirrorSyncJob } from "~/features/cloud-resources/server/mirror-sync-job";
import {
  databaseBackupJob,
  databaseHealthJob,
  databaseReaperJob,
  databaseTestRestoreJob,
} from "~/features/databases/server/database-background-jobs";
import { offsiteCopiesJob } from "~/features/offsite-backups/server/offsite-jobs";
import { actionPollerJob } from "~/features/operations/server/action-poller-job";
import { patchCheckJob } from "~/features/patching/server/patch-jobs";
import { stockHistoryJob } from "~/features/servers/server/stock-history-job";
import { stockQueueJob } from "~/features/servers/server/stock-queue-job";
import { snapshotSyncJob } from "~/features/snapshots/server/snapshot-sync-job";
import { vulnerabilityScanJob } from "~/features/vulnerabilities/server/vulnerability-jobs";

// Every in-process background job. Each feature adds its job here.
export const backgroundJobs: BackgroundJob[] = [
  actionPollerJob,
  appAgentSilenceJob,
  appDeployWatchdogJob,
  appDomainCheckJob,
  appLogsPruneJob,
  appMetricsPruneJob,
  appMovesJob,
  appUptimeCheckJob,
  backupAccountPurgeJob,
  databaseBackupJob,
  databaseHealthJob,
  databaseReaperJob,
  databaseTestRestoreJob,
  mirrorSyncJob,
  offsiteCopiesJob,
  patchCheckJob,
  sharedPostgresBackupJob,
  snapshotSyncJob,
  stockHistoryJob,
  stockQueueJob,
  vulnerabilityScanJob,
];
