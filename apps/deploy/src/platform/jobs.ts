import type { BackgroundJob } from "~/platform/background-jobs";
import { sharedPostgresBackupJob } from "~/features/app-databases/server/app-database-jobs";
import {
  appDeployWatchdogJob,
  appDomainCheckJob,
  appMetricsPruneJob,
} from "~/features/apps/server/app-background-jobs";
import { backupAccountPurgeJob } from "~/features/backup-boxes/server/backup-box-jobs";
import { billingJob } from "~/features/billing/server/billing-job";
import { mirrorSyncJob } from "~/features/cloud-resources/server/mirror-sync-job";
import {
  databaseHealthJob,
  databaseReaperJob,
  databaseTestRestoreJob,
} from "~/features/databases/server/database-background-jobs";
import {
  domainRenewalJob,
  domainTransferJob,
  registrarBalanceJob,
} from "~/features/domains/server/domain-background-jobs";
import { actionPollerJob } from "~/features/operations/server/action-poller-job";
import { unpaidPowerOffJob } from "~/features/servers/server/unpaid-power-off-job";
import { snapshotSyncJob } from "~/features/snapshots/server/snapshot-sync-job";

// Every in-process background job. Each feature adds its job here.
export const backgroundJobs: BackgroundJob[] = [
  actionPollerJob,
  appDeployWatchdogJob,
  appDomainCheckJob,
  appMetricsPruneJob,
  backupAccountPurgeJob,
  billingJob,
  databaseHealthJob,
  databaseReaperJob,
  databaseTestRestoreJob,
  domainRenewalJob,
  domainTransferJob,
  mirrorSyncJob,
  registrarBalanceJob,
  sharedPostgresBackupJob,
  snapshotSyncJob,
  unpaidPowerOffJob,
];
