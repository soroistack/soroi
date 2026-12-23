import { FEEDBACK_PRODUCTS } from "@soroi/suite/project-keys";
import { and, asc, eq } from "drizzle-orm";
import { feedbackTeam } from "~/features/feedback/server/schema";
import { team } from "~/features/workspaces/server/schema";
import { db, pool } from "~/platform/db";
import { badRequest } from "~/platform/trpc";

async function teamIds(workspaceId: string) {
  const rows = await db
    .select({ id: team.id })
    .from(team)
    .where(eq(team.workspaceId, workspaceId))
    .orderBy(asc(team.createdAt));
  return rows.map((row) => row.id);
}

// Returns null when the workspace turned feedback off for this project.
export async function feedbackTeamId(workspaceId: string, projectId: string) {
  const [picked] = await db
    .select({ teamId: feedbackTeam.teamId })
    .from(feedbackTeam)
    .where(
      and(
        eq(feedbackTeam.projectId, projectId),
        eq(feedbackTeam.workspaceId, workspaceId),
      ),
    );
  if (picked) return picked.teamId;
  return (await teamIds(workspaceId))[0] ?? null;
}

async function projectKeys(workspaceId: string) {
  const { rows } = await pool.query<{ id: string; name: string }>(
    `select id, name from keys.project_keys
     where workspace_id = $1 and revoked_at is null and products && $2::text[]
     order by lower(name), id`,
    [workspaceId, FEEDBACK_PRODUCTS],
  );
  return rows;
}

export async function feedbackProjects(workspaceId: string) {
  const [projects, picked, teams] = await Promise.all([
    projectKeys(workspaceId),
    db
      .select()
      .from(feedbackTeam)
      .where(eq(feedbackTeam.workspaceId, workspaceId)),
    teamIds(workspaceId),
  ]);
  return projects.map((project) => {
    const row = picked.find((p) => p.projectId === project.id);
    return { ...project, teamId: row ? row.teamId : (teams[0] ?? null) };
  });
}

export async function setFeedbackTeam(
  workspaceId: string,
  { projectId, teamId }: { projectId: string; teamId: string | null },
) {
  const projects = await projectKeys(workspaceId);
  if (!projects.some((project) => project.id === projectId))
    throw badRequest("Unknown project");
  if (teamId && !(await teamIds(workspaceId)).includes(teamId))
    throw badRequest("Unknown team");
  await db
    .insert(feedbackTeam)
    .values({ projectId, workspaceId, teamId })
    .onConflictDoUpdate({ target: feedbackTeam.projectId, set: { teamId } });
}
