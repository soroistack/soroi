import type { BackgroundJob } from "~/platform/background-jobs";

// Loaded on use: these read the env through the apps deps.
async function load() {
  const { db } = await import("~/platform/db");
  const { defaultCloudDeps } =
    await import("~/features/cloud-resources/server/service");
  const { loadAppDeps } = await import("~/features/apps/server/app-deps");
  return { db, loaded: await loadAppDeps(defaultCloudDeps) };
}

// Fails deployments whose command failed or ran too long, and moves stuck queues.
export const appDeployWatchdogJob: BackgroundJob = {
  name: "app-deploy-watchdog",
  intervalMs: 60_000,
  run: async () => {
    const { db, loaded } = await load();
    const { sweepDeployments, reportDeployments } =
      await import("~/features/apps/server/deployments");
    const finished = await sweepDeployments(db, {
      box: loaded.box,
      now: loaded.now(),
    });
    for (const outcome of finished) {
      await reportDeployments(db, outcome.app, outcome.changed, loaded);
    }
  },
};

// Pending domains become active once public DNS points them at their server.
export const appDomainCheckJob: BackgroundJob = {
  name: "app-domain-check",
  intervalMs: 5 * 60_000,
  run: async () => {
    const { db } = await import("~/platform/db");
    const { resolve4, resolve6 } = await import("node:dns/promises");
    const { checkPendingDomains } =
      await import("~/features/apps/server/domains");
    await checkPendingDomains(db, {
      resolver: { resolve4, resolve6 },
      now: new Date(),
    });
  },
};

// Active domains turn to "Not reachable" when HTTPS stops answering, and back when it answers again.
export const appUptimeCheckJob: BackgroundJob = {
  name: "app-uptime-check",
  intervalMs: 60_000,
  run: async () => {
    const { db } = await import("~/platform/db");
    const { checkDomainUptime } =
      await import("~/features/apps/server/domain-uptime");
    await checkDomainUptime(db, { fetch, now: new Date() });
  },
};

export const appMetricsPruneJob: BackgroundJob = {
  name: "app-metrics-prune",
  intervalMs: 60 * 60_000,
  run: async () => {
    const { db } = await import("~/platform/db");
    const { pruneMetricSamples } =
      await import("~/features/apps/server/host-agent");
    await pruneMetricSamples(db, new Date());
  },
};

// Continues app moves after a restart of Dokkr and fails phases that waited too long.
export const appMovesJob: BackgroundJob = {
  name: "app-moves",
  intervalMs: 30_000,
  run: async () => {
    const { db, loaded } = await load();
    const { sweepMoves } = await import("~/features/apps/server/app-move");
    await sweepMoves(db, { loaded });
  },
};

// One alert when an app server's agent stops calling for 10 minutes. Its next call alerts that it is back.
export const appAgentSilenceJob: BackgroundJob = {
  name: "app-agent-silence",
  intervalMs: 60_000,
  run: async () => {
    const { db } = await import("~/platform/db");
    const { alertSilentAgents } =
      await import("~/features/apps/server/host-security");
    await alertSilentAgents(db, new Date());
  },
};
