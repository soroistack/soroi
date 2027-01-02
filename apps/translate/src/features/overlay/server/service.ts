import { randomBytes } from "node:crypto";
import type { DbOrTx } from "~/platform/db";
import { and, eq, gt } from "drizzle-orm";
import { hashToken } from "~/features/api-tokens/server/service";
import { OVERLAY_GRANT_HOURS } from "~/features/overlay/overlay";
import { overlayGrant } from "~/features/overlay/server/schema";
import { project } from "~/features/projects/server/schema";
import { authMember, authUser as user } from "~/platform/auth-tables";

const TOKEN_PREFIX = "cdo_";

// Returns the plain token once. The in-page editor keeps it in the app origin's localStorage.
export async function createOverlayGrant(
  db: DbOrTx,
  input: { projectId: string; userId: string; origin: string; now?: Date },
) {
  const now = input.now ?? new Date();
  const token = `${TOKEN_PREFIX}${randomBytes(24).toString("base64url")}`;
  const expiresAt = new Date(now.getTime() + OVERLAY_GRANT_HOURS * 3600_000);
  await db.insert(overlayGrant).values({
    projectId: input.projectId,
    userId: input.userId,
    origin: input.origin,
    tokenHash: hashToken(token),
    createdAt: now,
    expiresAt,
  });
  return { token, expiresAt };
}

export type OverlayActor = NonNullable<
  Awaited<ReturnType<typeof authenticateOverlay>>
>;

// A grant counts only from its own origin, so a token copied to another site does nothing there.
export async function authenticateOverlay(
  db: DbOrTx,
  request: Request,
  now = new Date(),
) {
  const match = /^Bearer\s+(\S+)$/i.exec(
    request.headers.get("authorization") ?? "",
  );
  const token = match?.[1];
  const origin = request.headers.get("origin");
  if (!token?.startsWith(TOKEN_PREFIX) || !origin) return null;
  const [row] = await db
    .select({
      projectId: overlayGrant.projectId,
      userId: overlayGrant.userId,
      userName: user.name,
      origin: overlayGrant.origin,
    })
    .from(overlayGrant)
    .innerJoin(user, eq(user.id, overlayGrant.userId))
    .innerJoin(project, eq(project.id, overlayGrant.projectId))
    .innerJoin(
      authMember,
      and(
        eq(authMember.workspaceId, project.workspaceId),
        eq(authMember.userId, overlayGrant.userId),
      ),
    )
    .where(
      and(
        eq(overlayGrant.tokenHash, hashToken(token)),
        gt(overlayGrant.expiresAt, now),
      ),
    );
  if (!row || row.origin !== origin) return null;
  return row;
}
