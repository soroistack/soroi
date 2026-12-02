import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import { and, eq, isNotNull, isNull, or } from "drizzle-orm";
import { z } from "zod/v4";
import { ciDeployRequest } from "~/features/apps/apps";
import { queueDeployment } from "~/features/apps/server/deployments";
import { App, CiDeployToken } from "~/features/apps/server/schema";
import { bearerToken } from "~/features/databases/server/agent-api";
import { hashToken, tokenMatchesHash } from "~/platform/encryption";

export interface CiDeployResponse {
  status: number;
  body: Record<string, unknown>;
}

interface Deps {
  box: SecretBox;
  now: Date;
  baseUrl: string;
}

const UNAUTHORIZED: CiDeployResponse = {
  status: 401,
  body: { error: "unauthorized" },
};

function invalid(message: string): CiDeployResponse {
  return { status: 400, body: { error: "invalid_request", message } };
}

const appColumns = {
  id: App.id,
  slug: App.slug,
  deployTokenHash: App.deployTokenHash,
  sourceMode: App.sourceMode,
  deployOnPush: App.deployOnPush,
};

type CiApp = { id: string; slug: string } & Pick<
  typeof App.$inferSelect,
  "sourceMode" | "deployOnPush"
>;

// POST /api/deploy from the user's CI with { image, commitSha?, message?, app? }.
// "Authorization: Bearer <app deploy token>" deploys that app. A workspace CI token deploys the
// app that `app` names (slug or ID), only inside its workspace and only when the token's scope
// lists it. An image app with deployOnPush off only keeps the image as pendingImage.
export async function handleCiDeploy(
  db: DbOrTx,
  input: {
    authorization: string | null;
    body: unknown;
    limit: (key: string) => boolean;
  },
  deps: Deps,
): Promise<CiDeployResponse> {
  const token = bearerToken(input.authorization);
  if (!token) return UNAUTHORIZED;
  const tokenHash = hashToken(token);
  const [app] = await db
    .select(appColumns)
    .from(App)
    .where(and(eq(App.deployTokenHash, tokenHash), isNull(App.deletedAt)));
  if (app?.deployTokenHash && tokenMatchesHash(token, app.deployTokenHash)) {
    if (!input.limit(tokenHash)) {
      return { status: 429, body: { error: "rate_limited" } };
    }
    const parsed = ciDeployRequest.safeParse(input.body);
    if (!parsed.success) {
      return invalid("Send JSON { image, commitSha?, message? }.");
    }
    const named = parsed.data.app;
    if (named !== undefined && named !== app.slug && named !== app.id) {
      return invalid(`This deploy token deploys only the app "${app.slug}".`);
    }
    return deployImage(db, app, parsed.data, deps);
  }
  return handleWorkspaceToken(db, { ...input, token, tokenHash }, deps);
}

async function handleWorkspaceToken(
  db: DbOrTx,
  input: {
    token: string;
    tokenHash: string;
    body: unknown;
    limit: (key: string) => boolean;
  },
  deps: Deps,
): Promise<CiDeployResponse> {
  const [ciToken] = await db
    .select({
      id: CiDeployToken.id,
      workspaceId: CiDeployToken.workspaceId,
      tokenHash: CiDeployToken.tokenHash,
      appIds: CiDeployToken.appIds,
    })
    .from(CiDeployToken)
    .where(
      and(
        eq(CiDeployToken.tokenHash, input.tokenHash),
        isNull(CiDeployToken.revokedAt),
      ),
    );
  if (!ciToken || !tokenMatchesHash(input.token, ciToken.tokenHash)) {
    return UNAUTHORIZED;
  }
  const parsed = ciDeployRequest.safeParse(input.body);
  if (!parsed.success || parsed.data.app === undefined) {
    return invalid(
      "Send JSON { app, image, commitSha?, message? }. app is the app's slug or ID.",
    );
  }
  const named = parsed.data.app;
  // One limit per app, so one token can deploy many apps in the same CI run.
  if (!input.limit(`${input.tokenHash}:${named}`)) {
    return { status: 429, body: { error: "rate_limited" } };
  }
  const byId = z.uuid().safeParse(named).success;
  const [app] = await db
    .select(appColumns)
    .from(App)
    .where(
      and(
        eq(App.workspaceId, ciToken.workspaceId),
        isNull(App.deletedAt),
        byId ? or(eq(App.id, named), eq(App.slug, named)) : eq(App.slug, named),
      ),
    );
  // An app of another workspace looks the same as no app.
  if (!app) return { status: 404, body: { error: "unknown_app" } };
  if (!ciToken.appIds.includes(app.id)) {
    return {
      status: 403,
      body: {
        error: "app_not_in_scope",
        message: `This token may not deploy "${app.slug}". Add the app to the token in Settings.`,
      },
    };
  }
  await db
    .update(CiDeployToken)
    .set({ lastUsedAt: deps.now })
    .where(eq(CiDeployToken.id, ciToken.id));
  return deployImage(db, app, parsed.data, deps);
}

async function deployImage(
  db: DbOrTx,
  app: CiApp,
  data: z.infer<typeof ciDeployRequest>,
  deps: Deps,
): Promise<CiDeployResponse> {
  const appUrl = `${deps.baseUrl}/apps/${app.id}`;
  if (app.sourceMode === "image" && !app.deployOnPush) {
    const pending = {
      image: data.image,
      commitSha: data.commitSha ?? null,
      message: data.message ?? null,
      receivedAt: deps.now.toISOString(),
    };
    await db
      .update(App)
      .set({ pendingImage: pending })
      .where(and(eq(App.id, app.id), isNull(App.deletedAt)));
    return {
      status: 202,
      body: { held: true, image: pending.image, url: appUrl },
    };
  }
  const outcome = await queueDeployment(
    db,
    {
      appId: app.id,
      trigger: "ci",
      sourceKind: "image",
      sourceImage: data.image,
      commitSha: data.commitSha ?? null,
      commitMessage: data.message ?? null,
    },
    { box: deps.box, now: deps.now },
  );
  if (!outcome.deployment) {
    return { status: 404, body: { error: "unknown_app" } };
  }
  // A newer image went out, so an older waiting one must not deploy later.
  await db
    .update(App)
    .set({ pendingImage: null })
    .where(and(eq(App.id, app.id), isNotNull(App.pendingImage)));
  return {
    status: 202,
    body: {
      deploymentId: outcome.deployment.id,
      number: outcome.deployment.number,
      status: outcome.deployment.status,
      url: `${appUrl}?deployment=${outcome.deployment.id}`,
    },
  };
}
