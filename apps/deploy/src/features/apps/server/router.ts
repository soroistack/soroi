import { randomUUID } from "node:crypto";
import { tracked } from "@trpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod/v4";
import {
  APP_OPERATIONS,
  createCiTokenInput,
  deploymentsListInput,
  GITLAB_REDIRECT_PATH,
  planAppInput,
  registryHostSchema,
  setCiTokenAppsInput,
  setEnvRequest,
} from "~/features/apps/apps";
import { loadAppDeps } from "~/features/apps/server/app-deps";
import { watchMove } from "~/features/apps/server/app-move";
import {
  createCiToken,
  listCiTokens,
  revokeCiToken,
  setCiTokenApps,
} from "~/features/apps/server/ci-tokens";
import {
  dropEnvValues,
  stashEnvValues,
} from "~/features/apps/server/env-stash";
import {
  listBranches,
  listRepos,
  requireConnection,
  resolveRepo,
} from "~/features/apps/server/git-access";
import {
  createConnectState,
  disconnectGit,
} from "~/features/apps/server/git-connect";
import { App } from "~/features/apps/server/schema";
import {
  getAppDetail,
  getCiSnippets,
  getOwnedApp,
  getLimitSuggestions,
  getServerAppsSummary,
  listApps,
  listDeployments,
  listGitConnections,
  requireDeployment,
  watchDeploymentLogs,
} from "~/features/apps/server/service";
import {
  getStackOverview,
  listRecentDeployments,
  watchStackOverview,
} from "~/features/apps/server/stack-overview";
import { recordEvent } from "~/features/audit/server/service";
import { defaultCloudDeps } from "~/features/cloud-resources/server/service";
import {
  createPlanProcedures,
  unwrapRefusal,
} from "~/features/operations/server/plan-procedures";
import { runOperation } from "~/features/operations/server/service";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import { generateToken, hashToken } from "~/platform/encryption";
import { env } from "~/platform/env";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

const byId = z.object({ id: z.string() });
const loaded = () => loadAppDeps(defaultCloudDeps);

function userActor(user: { id: string; name?: string | null }) {
  return { type: "user" as const, id: user.id, label: user.name ?? null };
}

export const appsRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listApps(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure
    .input(byId)
    .query(({ ctx, input }) =>
      getAppDetail(ctx.db, ctx.workspace.id, input.id),
    ),

  deployments: workspaceProcedure
    .input(deploymentsListInput)
    .query(({ ctx, input }) =>
      listDeployments(ctx.db, ctx.workspace.id, input),
    ),

  deployment: workspaceProcedure
    .input(byId)
    .query(({ ctx, input }) =>
      requireDeployment(ctx.db, ctx.workspace.id, input.id),
    ),

  // The stored log, then new lines as the agent posts them, until the deployment finishes.
  // The event ID is the last log position, so a reconnect resumes where it stopped.
  logs: workspaceProcedure
    .input(
      z.object({
        deploymentId: z.uuid(),
        lastEventId: z.string().nullish(),
      }),
    )
    .subscription(async function* ({ ctx, input, signal }) {
      const resumeFrom = input.lastEventId?.split(":")[0];
      let position =
        resumeFrom && /^\d+$/.test(resumeFrom) ? Number(resumeFrom) : undefined;
      for await (const event of watchDeploymentLogs(ctx.db, {
        workspaceId: ctx.workspace.id,
        deploymentId: input.deploymentId,
        after: position,
        signal,
      })) {
        if (event.chunk) position = event.chunk.position;
        yield tracked(`${position ?? 0}:${event.status}`, event);
      }
    }),

  recentDeployments: workspaceProcedure.query(({ ctx }) =>
    listRecentDeployments(ctx.db, ctx.workspace.id),
  ),

  // Servers, apps, databases and recent deploys for the Home server cards.
  stack: workspaceProcedure.query(({ ctx }) =>
    getStackOverview(ctx.db, ctx.workspace.id),
  ),

  // The same overview, sent again when it changes: live CPU, deploy status, new apps.
  watchStack: workspaceProcedure.subscription(async function* ({
    ctx,
    signal,
  }) {
    for await (const event of watchStackOverview(ctx.db, {
      workspaceId: ctx.workspace.id,
      signal,
    })) {
      yield tracked(event.key, event.overview);
    }
  }),

  // The app's move as it advances. It ends when the move does.
  watchMove: workspaceProcedure
    .input(z.object({ appId: z.uuid() }))
    .subscription(async function* ({ ctx, input, signal }) {
      await getOwnedApp(ctx.db, ctx.workspace.id, input.appId);
      for await (const view of watchMove(ctx.db, {
        workspaceId: ctx.workspace.id,
        appId: input.appId,
        signal,
      })) {
        yield tracked(
          view ? `${view.status}:${view.phase}:${view.error ?? ""}` : "none",
          view,
        );
      }
    }),

  limitSuggestions: workspaceProcedure.query(({ ctx }) =>
    getLimitSuggestions(ctx.db, ctx.workspace.id),
  ),

  serverSummary: workspaceProcedure
    .input(z.object({ serverId: z.string() }))
    .query(({ ctx, input }) =>
      getServerAppsSummary(ctx.db, ctx.workspace, input.serverId),
    ),

  ciSnippets: workspaceProcedure
    .input(z.object({ appId: z.string() }))
    .query(({ ctx, input }) =>
      getCiSnippets(ctx.db, ctx.workspace.id, input.appId, env.BASE_URL),
    ),

  git: createTRPCRouter({
    // Which providers this Dokkr has. Without env vars the UI shows "not configured".
    providers: workspaceProcedure.query(async ({ ctx }) => {
      const deps = await loaded();
      const state = (provider: "github" | "gitlab") =>
        createConnectState(
          {
            workspaceId: ctx.workspace.id,
            userId: ctx.user.id,
            provider,
            now: new Date(),
          },
          env.AUTH_SECRET,
        );
      return {
        github: deps.git.github
          ? {
              configured: true as const,
              installUrl: deps.git.github.installUrl(state("github")),
            }
          : { configured: false as const, installUrl: null },
        gitlab: deps.git.gitlab
          ? {
              configured: true as const,
              authorizeUrl: deps.git.gitlab.authorizeUrl({
                redirectUri: `${env.BASE_URL}${GITLAB_REDIRECT_PATH}`,
                state: state("gitlab"),
              }),
            }
          : { configured: false as const, authorizeUrl: null },
      };
    }),

    connections: workspaceProcedure.query(({ ctx }) =>
      listGitConnections(ctx.db, ctx.workspace.id),
    ),

    repos: workspaceProcedure
      .input(z.object({ connectionId: z.string() }))
      .query(async ({ ctx, input }) => {
        const connection = await requireConnection(
          ctx.db,
          ctx.workspace.id,
          input.connectionId,
        );
        return listRepos(ctx.db, connection, await loaded());
      }),

    branches: workspaceProcedure
      .input(
        z.object({
          connectionId: z.string(),
          repo: z.string().min(3).max(255),
        }),
      )
      .query(async ({ ctx, input }) => {
        const connection = await requireConnection(
          ctx.db,
          ctx.workspace.id,
          input.connectionId,
        );
        const deps = await loaded();
        const repo = await resolveRepo(ctx.db, connection, input.repo, deps);
        return {
          defaultBranch: repo.defaultBranch,
          branches: await listBranches(ctx.db, connection, repo, deps),
        };
      }),

    disconnect: activeWorkspaceProcedure
      .input(z.object({ connectionId: z.uuid() }))
      .mutation(async ({ ctx, input }) => {
        const result = await disconnectGit(ctx.db, {
          workspaceId: ctx.workspace.id,
          connectionId: input.connectionId,
          userId: ctx.user.id,
        });
        if (!result.ok) throw trpcError("PRECONDITION_FAILED", result.reason);
        return { ok: true };
      }),
  }),

  // The values stay in memory for this one request. The free plan runs at once, so execute
  // finds them by the random ref. They are dropped whatever happens.
  setEnv: activeWorkspaceProcedure
    .input(setEnvRequest)
    .mutation(async ({ ctx, input }) => {
      const valuesRef = randomUUID();
      stashEnvValues(valuesRef, input.vars);
      try {
        const planned = unwrapRefusal(
          await runOperation(ctx.db, {
            workspace: ctx.workspace,
            actor: { type: "user", userId: ctx.user.id },
            operation: "app.set_env",
            input: {
              appId: input.appId,
              keys: Object.keys(input.vars),
              valuesRef,
            },
          }),
        );
        if (!("execution" in planned)) {
          throw trpcError(
            "PRECONDITION_FAILED",
            planned.decision.outcome === "reject"
              ? planned.decision.reason
              : "Soroi Deploy could not save the variables now. Try again.",
          );
        }
        const executed = unwrapRefusal(planned.execution);
        return { plan: executed.plan, result: executed.result };
      } finally {
        dropEnvValues(valuesRef);
      }
    }),

  // A new deploy token for CI mode. Shown once; Dokkr keeps only its hash. The old one stops working.
  createDeployToken: activeWorkspaceProcedure
    .input(z.object({ appId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const app = await getOwnedApp(ctx.db, ctx.workspace.id, input.appId);
      const token = generateToken("odp");
      await ctx.db
        .update(App)
        .set({ deployTokenHash: hashToken(token) })
        .where(and(eq(App.id, app.id), isNull(App.deletedAt)));
      await recordEvent(ctx.db, {
        workspaceId: ctx.workspace.id,
        actor: userActor(ctx.user),
        type: "app.deploy_token_created",
        subject: { type: "app", id: app.id, label: app.name },
        details: { replaced: app.deployTokenHash !== null },
      });
      return { token };
    }),

  // Workspace CI tokens: one CI secret that deploys a chosen set of apps.
  ciTokens: workspaceProcedure.query(({ ctx }) =>
    listCiTokens(ctx.db, ctx.workspace.id),
  ),

  createCiToken: activeWorkspaceProcedure
    .input(createCiTokenInput)
    .mutation(({ ctx, input }) =>
      createCiToken(ctx.db, {
        workspaceId: ctx.workspace.id,
        actor: userActor(ctx.user),
        name: input.name,
        appIds: input.appIds,
      }),
    ),

  setCiTokenApps: activeWorkspaceProcedure
    .input(setCiTokenAppsInput)
    .mutation(({ ctx, input }) =>
      setCiTokenApps(ctx.db, {
        workspaceId: ctx.workspace.id,
        actor: userActor(ctx.user),
        tokenId: input.tokenId,
        appIds: input.appIds,
      }),
    ),

  // A suspended workspace may still revoke: it only takes access away.
  revokeCiToken: workspaceProcedure
    .input(z.object({ tokenId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      revokeCiToken(ctx.db, {
        workspaceId: ctx.workspace.id,
        actor: userActor(ctx.user),
        tokenId: input.tokenId,
      }),
    ),

  // Pull credentials for a private registry. The password is stored encrypted and never returned.
  setRegistryCredentials: activeWorkspaceProcedure
    .input(
      z.discriminatedUnion("action", [
        z.object({
          action: z.literal("set"),
          appId: z.uuid(),
          host: registryHostSchema,
          username: z.string().trim().min(1).max(255),
          password: z.string().min(1).max(4096),
        }),
        z.object({ action: z.literal("clear"), appId: z.uuid() }),
      ]),
    )
    .mutation(async ({ ctx, input }) => {
      const app = await getOwnedApp(ctx.db, ctx.workspace.id, input.appId);
      const { box } = await loaded();
      await ctx.db
        .update(App)
        .set(
          input.action === "set"
            ? {
                registryHost: input.host,
                registryUser: input.username,
                encryptedRegistryPassword: box.encrypt(input.password),
              }
            : {
                registryHost: null,
                registryUser: null,
                encryptedRegistryPassword: null,
              },
        )
        .where(eq(App.id, app.id));
      await recordEvent(ctx.db, {
        workspaceId: ctx.workspace.id,
        actor: userActor(ctx.user),
        type: "app.registry_credentials_changed",
        subject: { type: "app", id: app.id, label: app.name },
        details: { action: input.action },
      });
      return { ok: true };
    }),

  ...createPlanProcedures(planAppInput, APP_OPERATIONS),
});
