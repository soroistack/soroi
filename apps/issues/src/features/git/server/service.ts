import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { branchOf, issueRefsIn, pushPayload } from "~/features/git/git";
import { gitWebhook, issueCommit } from "~/features/git/server/schema";
import { parseIdentifier } from "~/features/issues/issues";
import { issue } from "~/features/issues/server/schema";
import { publishChange } from "~/features/live/server/live-bus";
import { team } from "~/features/workspaces/server/schema";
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
      ref: sql<string>`${team.key} || '-' || ${issue.number}`,
    })
    .from(issue)
    .innerJoin(team, eq(team.id, issue.teamId))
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

// Receives push webhooks of GitHub and Soroi Git. Commits whose subject names an issue
// (feat: add totals (WEB-12)) are listed on it with the branches they were pushed to.
// Issues never change status from here. Other events only get a 204.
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
  const event =
    request.headers.get("x-github-event") ??
    request.headers.get("x-plaingit-event");
  if (event !== "push") return new Response(null, { status: 204 });
  const parsed = pushPayload.safeParse(jsonOf(body));
  if (!parsed.success) {
    return Response.json(
      { error: z.prettifyError(parsed.error) },
      { status: 400 },
    );
  }
  const { ref, deleted, commits, repository } = parsed.data;
  const branch = branchOf(ref);
  if (!branch) return new Response(null, { status: 204 });
  const workspaceIssues = db
    .select({ id: issue.id })
    .from(issue)
    .where(eq(issue.workspaceId, workspaceId));
  if (deleted) {
    await db
      .update(issueCommit)
      .set({ branches: sql`array_remove(${issueCommit.branches}, ${branch})` })
      .where(
        and(
          eq(issueCommit.repo, repository.full_name),
          inArray(issueCommit.issueId, workspaceIssues),
        ),
      );
    publishChange(workspaceId);
    return Response.json({ linked: 0 });
  }
  const { teams } = await workspaceOverview(workspaceId);
  const keys = teams.map((t) => t.key);
  const subjects = commits.map((c) => ({
    ...c,
    subject: c.message.split("\n")[0] ?? "",
  }));
  const found = await issuesByRefs(
    workspaceId,
    subjects.flatMap((c) => issueRefsIn(c.subject, keys)),
  );
  let linked = 0;
  for (const c of subjects) {
    const refs = issueRefsIn(c.subject, keys);
    for (const row of found.filter((f) => refs.includes(f.ref))) {
      await db
        .insert(issueCommit)
        .values({
          issueId: row.id,
          repo: repository.full_name,
          sha: c.id,
          subject: c.subject,
          url: c.url,
          author: typeof c.author === "string" ? c.author : c.author.name,
          branches: [branch],
        })
        .onConflictDoUpdate({
          target: [issueCommit.issueId, issueCommit.sha],
          set: {
            branches: sql`array_append(array_remove(${issueCommit.branches}, ${branch}), ${branch})`,
          },
        });
      linked += 1;
    }
  }
  if (linked > 0) publishChange(workspaceId);
  return Response.json({ linked });
}
