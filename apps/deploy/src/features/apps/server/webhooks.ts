import type { LoadedAppDeps } from "~/features/apps/server/app-deps";
import type { AppRow, DeploymentRow } from "~/features/apps/server/deployments";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod/v4";
import { branchOfRef } from "~/features/apps/apps";
import {
  queueDeployment,
  reportDeployments,
} from "~/features/apps/server/deployments";
import { App, GitConnection } from "~/features/apps/server/schema";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import { hashToken, tokenMatchesHash } from "~/platform/encryption";
import { verifyGithubSignature } from "~/providers/github/webhook-signature";

export interface WebhookResponse {
  status: number;
  body: Record<string, unknown>;
  // Work the route runs after it answered, e.g. commit statuses. Never throws.
  after: () => Promise<void>;
}

const NOTHING = () => Promise.resolve();

function respond(
  status: number,
  body: Record<string, unknown>,
  after: () => Promise<void> = NOTHING,
): WebhookResponse {
  return { status, body, after };
}

const ZERO_SHA = /^0{40}$/;

// A signed GitHub push replays forever, and X-GitHub-Delivery is not signed. Dokkr refuses a push
// whose signed push time is older than this, so a recorded push cannot deploy an old commit later.
export const GITHUB_PUSH_MAX_AGE_MS = 15 * 60 * 1000;

// GitHub sends repository.pushed_at as Unix seconds in push events.
const pushedAtSchema = z
  .union([z.number(), z.string()])
  .transform((value) =>
    typeof value === "number" ? new Date(value * 1000) : new Date(value),
  )
  .refine((date) => !Number.isNaN(date.getTime()));

const githubPushSchema = z.object({
  ref: z.string(),
  after: z.string(),
  deleted: z.boolean().optional(),
  repository: z.object({
    id: z.number(),
    full_name: z.string(),
    pushed_at: pushedAtSchema,
  }),
  installation: z.object({ id: z.number() }),
  head_commit: z
    .object({
      id: z.string(),
      message: z.string(),
      author: z.object({ name: z.string() }).nullable().optional(),
    })
    .nullable()
    .optional(),
});

const githubInstallationSchema = z.object({
  action: z.string(),
  installation: z.object({ id: z.number() }),
});

const gitlabPushSchema = z.object({
  object_kind: z.literal("push"),
  ref: z.string(),
  after: z.string(),
  checkout_sha: z.string().nullable().optional(),
  user_name: z.string().optional(),
  project: z.object({ id: z.number() }),
  commits: z
    .array(
      z.object({
        id: z.string(),
        message: z.string(),
        author: z.object({ name: z.string() }).optional(),
      }),
    )
    .default([]),
});

function parseJson(rawBody: string) {
  try {
    return JSON.parse(rawBody) as unknown;
  } catch {
    return null;
  }
}

interface Push {
  branch: string;
  sha: string;
  message: string | null;
  author: string | null;
  deliveryId: string | null;
  pushedAt?: Date;
}

async function queuePushes(
  db: DbOrTx,
  apps: AppRow[],
  push: Push,
  loaded: LoadedAppDeps,
) {
  const reports: { app: AppRow; changed: DeploymentRow[] }[] = [];
  let queued = 0;
  for (const app of apps) {
    const outcome = await queueDeployment(
      db,
      {
        appId: app.id,
        trigger: "push",
        sourceKind: "git",
        branch: push.branch,
        commitSha: push.sha,
        commitMessage: push.message,
        commitAuthor: push.author,
        deliveryId: push.deliveryId,
        pushedAt: push.pushedAt,
      },
      { box: loaded.box, now: loaded.now() },
    );
    if (outcome.deployment && !outcome.duplicate) queued += 1;
    reports.push({ app, changed: outcome.changed });
  }
  const after = async () => {
    for (const report of reports) {
      try {
        await reportDeployments(db, report.app, report.changed, loaded);
      } catch (error) {
        console.error(
          "Commit status report failed.",
          error instanceof Error ? error.message : "",
        );
      }
    }
  };
  return { queued, after };
}

// GitHub App webhook. One secret for the whole app. A push to an app's branch queues a deploy,
// unless the app has deploy on push off. A redelivery of the same delivery ID or commit does nothing,
// and a push older than GITHUB_PUSH_MAX_AGE_MS does nothing.
export async function handleGithubWebhook(
  db: DbOrTx,
  input: {
    rawBody: string;
    signature: string | null;
    event: string | null;
    deliveryId: string | null;
  },
  loaded: LoadedAppDeps,
): Promise<WebhookResponse> {
  if (!loaded.git.github || loaded.git.githubWebhookSecret === "") {
    return respond(503, { error: "github_not_configured" });
  }
  if (
    !verifyGithubSignature({
      rawBody: input.rawBody,
      signature: input.signature,
      secret: loaded.git.githubWebhookSecret,
    })
  ) {
    return respond(401, { error: "invalid_signature" });
  }
  const payload = parseJson(input.rawBody);
  if (input.event === "ping") return respond(200, { ok: true });

  if (input.event === "installation") {
    const parsed = githubInstallationSchema.safeParse(payload);
    if (parsed.success && parsed.data.action === "deleted") {
      await disconnectGithubInstallation(
        db,
        String(parsed.data.installation.id),
      );
    }
    return respond(202, {
      ignored: parsed.success ? parsed.data.action : "unknown",
    });
  }
  if (input.event !== "push") return respond(202, { ignored: input.event });

  const parsed = githubPushSchema.safeParse(payload);
  if (!parsed.success) return respond(400, { error: "invalid_payload" });
  const push = parsed.data;
  const branch = branchOfRef(push.ref);
  if (!branch || push.deleted === true || ZERO_SHA.test(push.after)) {
    return respond(202, { ignored: "not a branch push" });
  }
  const pushedAt = push.repository.pushed_at;
  if (loaded.now().getTime() - pushedAt.getTime() > GITHUB_PUSH_MAX_AGE_MS) {
    return respond(202, {
      ignored: "push is older than 15 minutes; deploy it with deploy_app",
    });
  }
  const connections = await db
    .select({ id: GitConnection.id })
    .from(GitConnection)
    .where(
      and(
        eq(GitConnection.provider, "github"),
        eq(GitConnection.externalId, String(push.installation.id)),
      ),
    );
  if (connections.length === 0)
    return respond(202, { ignored: "unknown installation" });
  const apps = await db
    .select()
    .from(App)
    .where(
      and(
        inArray(
          App.gitConnectionId,
          connections.map((row) => row.id),
        ),
        eq(App.repoId, String(push.repository.id)),
        eq(App.branch, branch),
        eq(App.sourceMode, "git"),
        isNull(App.deletedAt),
      ),
    );
  if (apps.length === 0)
    return respond(202, { ignored: "no app on this branch" });
  const pushApps = apps.filter((app) => app.deployOnPush);
  if (pushApps.length === 0)
    return respond(202, { ignored: "deploy on push is off" });
  const head = push.head_commit;
  const { queued, after } = await queuePushes(
    db,
    pushApps,
    {
      branch,
      sha: push.after,
      message: head?.id === push.after ? head.message : null,
      author: head?.id === push.after ? (head.author?.name ?? null) : null,
      deliveryId: input.deliveryId?.slice(0, 100) ?? null,
      pushedAt,
    },
    loaded,
  );
  return respond(202, { queued }, after);
}

async function disconnectGithubInstallation(
  db: DbOrTx,
  installationId: string,
) {
  const removed = await db
    .delete(GitConnection)
    .where(
      and(
        eq(GitConnection.provider, "github"),
        eq(GitConnection.externalId, installationId),
      ),
    )
    .returning({
      id: GitConnection.id,
      workspaceId: GitConnection.workspaceId,
      accountLogin: GitConnection.accountLogin,
    });
  for (const row of removed) {
    await recordEvent(db, {
      workspaceId: row.workspaceId,
      actor: SYSTEM_AUDIT_ACTOR,
      type: "git.disconnected",
      subject: { type: "git_connection", id: row.id, label: row.accountLogin },
      details: {
        provider: "github",
        reason: "The GitHub App was uninstalled.",
      },
    });
  }
}

// GitLab project webhook. Each app has its own secret token; Dokkr finds the app by its hash.
// GitLab signs nothing and sends no push time: whoever has a recorded hook has the token and can
// forge any push, so replay checks add nothing. The token is the only protection.
export async function handleGitlabWebhook(
  db: DbOrTx,
  input: {
    rawBody: string;
    token: string | null;
    event: string | null;
    deliveryId: string | null;
  },
  loaded: LoadedAppDeps,
): Promise<WebhookResponse> {
  if (!loaded.git.gitlab)
    return respond(503, { error: "gitlab_not_configured" });
  if (!input.token || input.token.length > 200) {
    return respond(401, { error: "invalid_token" });
  }
  const [app] = await db
    .select()
    .from(App)
    .where(
      and(
        eq(App.webhookTokenHash, hashToken(input.token)),
        isNull(App.deletedAt),
      ),
    );
  if (
    !app?.webhookTokenHash ||
    !tokenMatchesHash(input.token, app.webhookTokenHash)
  ) {
    return respond(401, { error: "invalid_token" });
  }
  if (input.event !== "Push Hook")
    return respond(202, { ignored: input.event });
  const parsed = gitlabPushSchema.safeParse(parseJson(input.rawBody));
  if (!parsed.success) return respond(400, { error: "invalid_payload" });
  const push = parsed.data;
  const branch = branchOfRef(push.ref);
  const sha = push.checkout_sha ?? push.after;
  if (
    !branch ||
    ZERO_SHA.test(push.after) ||
    String(push.project.id) !== app.repoId ||
    branch !== app.branch
  ) {
    return respond(202, { ignored: "not this app's branch" });
  }
  // An app switched to CI images keeps its GitLab hook, so switching back needs no new hook.
  if (app.sourceMode !== "git") {
    return respond(202, { ignored: "the app runs images from CI" });
  }
  if (!app.deployOnPush) {
    return respond(202, { ignored: "deploy on push is off" });
  }
  const head = push.commits.find((commit) => commit.id === sha);
  const { queued, after } = await queuePushes(
    db,
    [app],
    {
      branch,
      sha,
      message: head?.message ?? null,
      author: head?.author?.name ?? push.user_name ?? null,
      deliveryId: input.deliveryId?.slice(0, 100) ?? null,
    },
    loaded,
  );
  return respond(202, { queued }, after);
}
