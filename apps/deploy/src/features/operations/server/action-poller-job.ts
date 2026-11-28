import type { ActionSource } from "~/features/operations/server/action-tracker";
import type { BackgroundJob } from "~/platform/background-jobs";
import { pollPendingActions } from "~/features/operations/server/action-tracker";
import { getProjectToken } from "~/features/project-pool/server/service";
import { db } from "~/platform/db";
import { getActions } from "~/providers/hetzner/actions";
import { createProjectClients } from "~/providers/hetzner/project-clients";

const hetznerActionSource: ActionSource = async (
  hetznerProjectId,
  actionIds,
) => {
  const token = await getProjectToken(db, hetznerProjectId);
  const { cloud } = createProjectClients({
    projectId: hetznerProjectId,
    token,
  });
  const actions = await getActions(cloud.withPriority("background"), actionIds);
  return actions.map((action) => ({
    hetznerActionId: action.id,
    status: action.status,
    progress: action.progress,
    error: action.error,
    startedAt: new Date(action.startedAt),
    finishedAt: action.finishedAt ? new Date(action.finishedAt) : null,
  }));
};

// Ticks every second. pollPendingActions only asks Hetzner about actions whose backoff time has passed.
export const actionPollerJob: BackgroundJob = {
  name: "operations.poll-actions",
  intervalMs: 1000,
  run: async () => {
    await pollPendingActions(db, hetznerActionSource);
  },
};
