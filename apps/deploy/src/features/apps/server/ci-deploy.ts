import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { ciDeployRequest } from "~/features/apps/apps";
import { queueDeployment } from "~/features/apps/server/deployments";
import { App } from "~/features/apps/server/schema";
import { bearerToken } from "~/features/databases/server/agent-api";
import { hashToken, tokenMatchesHash } from "~/platform/encryption";

export interface CiDeployResponse {
  status: number;
  body: Record<string, unknown>;
}

// POST /api/deploy from the user's CI: "Authorization: Bearer <app deploy token>" and
// { image, commitSha?, message? }. Queues an image deployment of that app. An image app with
// deployOnPush off only keeps the image as pendingImage, for the owner to deploy.
export async function handleCiDeploy(
  db: DbOrTx,
  input: {
    authorization: string | null;
    body: unknown;
    limit: (key: string) => boolean;
  },
  deps: { box: SecretBox; now: Date; baseUrl: string },
): Promise<CiDeployResponse> {
  const token = bearerToken(input.authorization);
  if (!token) return { status: 401, body: { error: "unauthorized" } };
  const tokenHash = hashToken(token);
  const [app] = await db
    .select({
      id: App.id,
      deployTokenHash: App.deployTokenHash,
      sourceMode: App.sourceMode,
      deployOnPush: App.deployOnPush,
    })
    .from(App)
    .where(and(eq(App.deployTokenHash, tokenHash), isNull(App.deletedAt)));
  if (!app?.deployTokenHash || !tokenMatchesHash(token, app.deployTokenHash)) {
    return { status: 401, body: { error: "unauthorized" } };
  }
  if (!input.limit(tokenHash)) {
    return { status: 429, body: { error: "rate_limited" } };
  }
  const parsed = ciDeployRequest.safeParse(input.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error: "invalid_request",
        message: "Send JSON { image, commitSha?, message? }.",
      },
    };
  }
  const appUrl = `${deps.baseUrl}/apps/${app.id}`;
  if (app.sourceMode === "image" && !app.deployOnPush) {
    const pending = {
      image: parsed.data.image,
      commitSha: parsed.data.commitSha ?? null,
      message: parsed.data.message ?? null,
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
      sourceImage: parsed.data.image,
      commitSha: parsed.data.commitSha ?? null,
      commitMessage: parsed.data.message ?? null,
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
