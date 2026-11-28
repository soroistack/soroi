import type { CheckState, CheckStatus } from "~/features/checks/checks";
import { and, asc, eq, inArray } from "drizzle-orm";
import { CHECK_STATES, combine } from "~/features/checks/checks";
import { commitStatuses } from "~/features/checks/server/schema";
import { db } from "~/platform/db";

const fullSha = /^[0-9a-f]{40}$/;

export interface StatusInput {
  state?: string;
  context?: string;
  description?: string;
  targetUrl?: string;
}

type SetResult =
  | { ok: true; status: CheckStatus }
  | { ok: false; status: 400; message: string };

const bad = (message: string): SetResult => ({
  ok: false,
  status: 400,
  message,
});

function isState(value: string): value is CheckState {
  return (CHECK_STATES as readonly string[]).includes(value);
}

function validTargetUrl(raw: string) {
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const seconds = (d: Date) => Math.floor(d.getTime() / 1000);

// Records one CI result. creatorId is null for PlainGit's own pipelines.
export async function setStatus(
  repoId: number,
  creatorId: string | null,
  sha: string,
  input: StatusInput,
): Promise<SetResult> {
  if (!fullSha.test(sha))
    return bad("sha must be a full 40-character commit SHA");
  const state = input.state ?? "";
  if (!isState(state))
    return bad("state must be pending, success, failure or error");
  const context = (input.context ?? "").trim() || "default";
  const description = input.description ?? "";
  if (context.length > 100 || description.length > 300)
    return bad("context can have 100 characters and description 300");
  const targetUrl = input.targetUrl ?? "";
  if (targetUrl && !validTargetUrl(targetUrl))
    return bad("target_url must be an http or https URL");
  const now = new Date();
  await db
    .insert(commitStatuses)
    .values({
      repoId,
      sha,
      context,
      state,
      description,
      targetUrl,
      creatorId,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [
        commitStatuses.repoId,
        commitStatuses.sha,
        commitStatuses.context,
      ],
      set: { state, description, targetUrl, creatorId, updatedAt: now },
    });
  return {
    ok: true,
    status: {
      context,
      state,
      description,
      target_url: targetUrl,
      created_at: seconds(now),
      updated_at: seconds(now),
    },
  };
}

export async function statusesFor(
  repoId: number,
  sha: string,
): Promise<CheckStatus[]> {
  if (!sha) return [];
  const rows = await db
    .select()
    .from(commitStatuses)
    .where(and(eq(commitStatuses.repoId, repoId), eq(commitStatuses.sha, sha)))
    .orderBy(asc(commitStatuses.context));
  return rows.map((r) => ({
    context: r.context,
    state: r.state,
    description: r.description,
    target_url: r.targetUrl,
    created_at: seconds(r.createdAt),
    updated_at: seconds(r.updatedAt),
  }));
}

export async function combinedFor(repoId: number, sha: string) {
  const list = await statusesFor(repoId, sha);
  return combine(list.map((s) => s.state));
}

// The combined state of each commit that has results. Commits without results are left out.
export async function summaries(repoId: number, shas: string[]) {
  const out: Record<string, string> = {};
  const wanted = [...new Set(shas.filter(Boolean))];
  if (wanted.length === 0) return out;
  const rows = await db
    .select({ sha: commitStatuses.sha, state: commitStatuses.state })
    .from(commitStatuses)
    .where(
      and(
        eq(commitStatuses.repoId, repoId),
        inArray(commitStatuses.sha, wanted),
      ),
    );
  const bySha = new Map<string, string[]>();
  for (const r of rows)
    bySha.set(r.sha, [...(bySha.get(r.sha) ?? []), r.state]);
  for (const [sha, states] of bySha) out[sha] = combine(states);
  return out;
}
