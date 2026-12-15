import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod/v4";
import {
  GIT_ACTOR_ID,
  issueRefsIn,
  mergeRequestPayload,
  stateAfter,
} from "~/features/git/git";
import { gitWebhook, issueMergeRequest } from "~/features/git/server/schema";
import { parseIdentifier } from "~/features/issues/issues";
import { issue } from "~/features/issues/server/schema";
import { updateIssue } from "~/features/issues/server/service";
import { publishChange } from "~/features/live/server/live-bus";
import { team, workflowState } from "~/features/workspaces/server/schema";
import { workspaceOverview } from "~/features/workspaces/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const webhookUrl = (workspaceId: string) =>
  `${env.BASE_URL}/api/git/${workspaceId}`;

export async function webhookSettings(workspaceId: string) {
  const [hook] = await db
    .select({ secret: gitWebhook.secret })
    .from(gitWebhook)
    .where(eq(gitWebhook.workspaceId, workspaceId));
  return { url: webhookUrl(workspaceId), secret: hook?.secret ?? null };
}

// A new secret stops deliveries signed with the old one.
export async function newWebhookSecret(workspaceId: string) {
  const secret = randomBytes(24).toString("base64url");
  await db
    .insert(gitWebhook)
    .values({ workspaceId, secret })
    .onConflictDoUpdate({
      target: gitWebhook.workspaceId,
      set: { secret, createdAt: new Date() },
    });
}

function validSignature(secret: string, body: string, header: string | null) {
  const expected = Buffer.from(
    `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`,
  );
  const given = Buffer.from(header ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function jsonOf(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

async function issuesByRefs(workspaceId: string, refs: string[]) {
  const parsed = refs
    .map(parseIdentifier)
    .filter((p): p is NonNullable<typeof p> => p !== null);
  if (parsed.length === 0) return [];
  return db
    .select({
      id: issue.id,
      stateId: issue.stateId,
      kind: workflowState.kind,
    })
    .from(issue)
    .innerJoin(team, eq(team.id, issue.teamId))
    .innerJoin(workflowState, eq(workflowState.id, issue.stateId))
    .where(
      and(
        eq(issue.workspaceId, workspaceId),
        or(
          ...parsed.map((p) =>
            and(eq(team.key, p.key), eq(issue.number, p.number)),
          ),
        ),
      ),
    );
}

// Receives Soroi Git webhooks. Merge requests with an issue id in the branch name or title link
// to the issue and move it (stateAfter). Pushes and pings only get a 204.
export async function handleGitWebhook(request: Request, workspaceId: string) {
  const body = await request.text();
  const [hook] = z.uuid().safeParse(workspaceId).success
    ? await db
        .select({ secret: gitWebhook.secret })
        .from(gitWebhook)
        .where(eq(gitWebhook.workspaceId, workspaceId))
    : [];
  if (
    !hook ||
    !validSignature(
      hook.secret,
      body,
      request.headers.get("x-hub-signature-256"),
    )
  ) {
    return Response.json({ error: "Bad signature" }, { status: 401 });
  }
  if (request.headers.get("x-plaingit-event") !== "merge_request") {
    return new Response(null, { status: 204 });
  }
  const parsed = mergeRequestPayload.safeParse(jsonOf(body));
  if (!parsed.success) {
    return Response.json(
      { error: z.prettifyError(parsed.error) },
      { status: 400 },
    );
  }
  const { action, merge_request: mr, repository } = parsed.data;
  const overview = await workspaceOverview(workspaceId);
  const refs = issueRefsIn(
    [mr.source_branch, mr.title],
    overview.teams.map((t) => t.key),
  );
  const found = await issuesByRefs(workspaceId, refs);
  for (const row of found) {
    const existing = await db
      .select({ id: issueMergeRequest.id })
      .from(issueMergeRequest)
      .where(
        and(
          eq(issueMergeRequest.issueId, row.id),
          eq(issueMergeRequest.url, mr.url),
        ),
      );
    const fields = {
      repo: repository.full_name,
      number: mr.number,
      title: mr.title,
      state: mr.state,
      updatedAt: new Date(),
    };
    await db
      .insert(issueMergeRequest)
      .values({ issueId: row.id, url: mr.url, ...fields })
      .onConflictDoUpdate({
        target: [issueMergeRequest.issueId, issueMergeRequest.url],
        set: fields,
      });
    // An open merge request whose title gets the issue id later counts as opened for that issue.
    const linkedNow = existing.length === 0 && action === "updated";
    const stateId = stateAfter(
      linkedNow ? "opened" : action,
      { id: row.stateId, kind: row.kind },
      overview.states,
    );
    if (stateId) {
      await updateIssue(workspaceId, GIT_ACTOR_ID, { id: row.id, stateId });
    }
  }
  if (found.length > 0) publishChange(workspaceId);
  return Response.json({ linked: found.length });
}
