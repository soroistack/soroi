import { randomUUID } from "node:crypto";
import { z } from "zod/v4";
import { setEnvRequest } from "~/features/apps/apps";
import {
  dropEnvValues,
  dropEnvValuesAfter,
  stashEnvValues,
} from "~/features/apps/server/env-stash";
import {
  getAppDetail,
  listApps,
  listDeployments,
  tailDeploymentLogs,
} from "~/features/apps/server/service";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";
import { operationToolOutput } from "~/features/mcp/server/tool-results";
import { PLAN_TTL_MS } from "~/features/operations/operations";
import { runOperation } from "~/features/operations/server/service";

const appIdInput = z.object({
  id: z.uuid().describe("The app ID from list_apps."),
});

export const listAppsTool = defineMcpTool({
  name: "list_apps",
  title: "List apps",
  description:
    "Lists the workspace's apps: status, server, repo and branch or image mode, last deployment, domains, and live CPU and memory from the server agent.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const apps = await listApps(db, workspace.id);
    return {
      text: `${apps.length} ${apps.length === 1 ? "app" : "apps"}.`,
      data: apps,
    };
  },
});

export const getAppTool = defineMcpTool({
  name: "get_app",
  title: "Get app",
  description:
    "Shows one app: settings (port, health check, limits, build, release command), its source (sourceMode git or image; git: repo, branch and whether a push deploys, deployOnPush; image: whether CI images deploy at once, deployOnPush, and the image that waits for a deploy, pendingImage; linkedRepo is the repository an image app keeps for switching back), env var names (never values), domains with DNS status, the live deployment and whether a deploy token exists.",
  access: "read",
  input: appIdInput,
  run: async ({ db, workspace }, input) => {
    const app = await getAppDetail(db, workspace.id, input.id);
    return { text: `App "${app.name}" is ${app.status}.`, data: app };
  },
});

export const listDeploymentsTool = defineMcpTool({
  name: "list_deployments",
  title: "List deployments",
  description:
    "Lists an app's deployments, newest first: number, trigger (push, manual, ci, rollback), commit, status (queued, building, releasing, live, failed, cancelled, superseded), duration and error. Pass nextCursor back as cursor for older ones.",
  access: "read",
  input: z.object({
    appId: z.uuid().describe("The app ID from list_apps."),
    cursor: z.uuid().optional().describe("nextCursor from the previous page."),
    limit: z.int().min(1).max(50).default(20),
  }),
  run: async ({ db, workspace }, input) => {
    const page = await listDeployments(db, workspace.id, input);
    return {
      text: `${page.items.length} ${page.items.length === 1 ? "deployment" : "deployments"}.`,
      data: page,
    };
  },
});

export const getDeploymentLogsTool = defineMcpTool({
  name: "get_deployment_logs",
  title: "Get deployment logs",
  description:
    "Returns the last lines of a deployment's build, release and deploy log, each prefixed with its stream. Use it to find out why a deploy failed.",
  access: "read",
  input: z.object({
    deploymentId: z.uuid().describe("A deployment ID from list_deployments."),
    lines: z.int().min(1).max(500).default(100),
  }),
  run: async ({ db, workspace }, input) => {
    const tail = await tailDeploymentLogs(
      db,
      workspace.id,
      input.deploymentId,
      input.lines,
    );
    return {
      text: `Deployment #${tail.deployment.number} is ${tail.deployment.status}. ${tail.lines.length} log lines.`,
      data: {
        status: tail.deployment.status,
        error: tail.deployment.error,
        truncated: tail.deployment.logTruncated,
        lines: tail.lines,
      },
    };
  },
});

// Values pass only through the in-memory stash. The operation input and the plan hold the keys.
export const setAppEnvTool = defineMcpTool({
  name: "set_app_env",
  title: "Set app env vars",
  description:
    "Sets environment variables of an app, e.g. API keys or DATABASE_URL. Soroi Deploy stores the values encrypted and never shows them again, not even to you. New plain variables are set at once. Replacing a variable, or setting a secret (a name with KEY, SECRET, TOKEN or PASSWORD, or a database URL), needs approval. Free. They take effect with the next deploy; call deploy_app to apply them now.",
  access: "write",
  input: setEnvRequest,
  run: async (ctx, input) => {
    const valuesRef = randomUUID();
    stashEnvValues(valuesRef, input.vars);
    let waiting = false;
    try {
      const outcome = await runOperation(
        ctx.db,
        {
          workspace: ctx.workspace,
          actor: ctx.actor,
          operation: "app.set_env",
          input: {
            appId: input.appId,
            keys: Object.keys(input.vars),
            valuesRef,
          },
        },
        ctx.operations,
      );
      waiting = outcome.ok && outcome.decision.outcome === "await_approval";
      return operationToolOutput(outcome, ctx.baseUrl);
    } finally {
      if (waiting) dropEnvValuesAfter(valuesRef, PLAN_TTL_MS);
      else dropEnvValues(valuesRef);
    }
  },
});

export const appTools = [
  listAppsTool,
  getAppTool,
  listDeploymentsTool,
  getDeploymentLogsTool,
  setAppEnvTool,
];
