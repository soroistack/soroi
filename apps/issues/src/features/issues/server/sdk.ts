import { checkProjectKey, keyFromRequest } from "@soroi/suite/project-keys";
import { z } from "zod/v4";
import {
  descriptionSchema,
  issuePath,
  titleSchema,
} from "~/features/issues/issues";
import { createIssue } from "~/features/issues/server/service";
import { publishChange } from "~/features/live/server/live-bus";
import { findByRef, PRIORITY_INPUT, priorityValue } from "~/features/mcp/mcp";
import { labelIdsFrom } from "~/features/mcp/server/tools";
import { workspaceOverview } from "~/features/workspaces/server/service";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

const input = z.object({
  team: z.string().min(1),
  title: titleSchema,
  description: descriptionSchema.default(""),
  priority: z.enum(PRIORITY_INPUT).default("none"),
  labels: z.array(z.string()).max(20).default([]),
});

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

// Issues made with a key show the person who made the key as the creator.
// When that person is gone, the workspace owner stands in.
export async function creatorOf(key: {
  workspaceId: string;
  createdBy: string | null;
}) {
  const { rows } = await pool.query<{ user_id: string }>(
    `select user_id from auth.members where workspace_id = $1
     order by (user_id = $2) desc, (role = 'owner') desc limit 1`,
    [key.workspaceId, key.createdBy],
  );
  return rows[0]?.user_id ?? null;
}

// The soroi package's issues.create. Server code only: there are no CORS headers.
export async function handleSdkIssue(request: Request) {
  const check = await checkProjectKey(
    (sql, params) => pool.query(sql, params),
    keyFromRequest(request),
    "issues",
  );
  if (!check.ok) return json({ error: check.error }, check.status);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return json({ error: z.prettifyError(parsed.error) }, 400);

  const workspaceId = check.key.workspaceId;
  const overview = await workspaceOverview(workspaceId);
  const team = findByRef(overview.teams, parsed.data.team, (t) => t.key);
  if (!team) return json({ error: `No team "${parsed.data.team}".` }, 400);
  const labels = labelIdsFrom(overview, parsed.data.labels);
  if (labels.unknown)
    return json({ error: `No label "${labels.unknown}".` }, 400);
  const creatorId = await creatorOf(check.key);
  if (!creatorId)
    return json({ error: "The key's workspace has no members." }, 409);

  const created = await createIssue(workspaceId, creatorId, {
    teamId: team.id,
    title: parsed.data.title,
    description: parsed.data.description,
    priority: priorityValue(parsed.data.priority),
    assigneeId: null,
    labelIds: labels.ids ?? [],
  });
  publishChange(workspaceId);
  return json({
    id: created.identifier,
    url: `${env.BASE_URL}${issuePath(created.identifier)}`,
  });
}
