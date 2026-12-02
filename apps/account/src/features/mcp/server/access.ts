import type { AccessLevel, McpAppId } from "@soroi/mcp";
import { DEFAULT_ACCESS, MCP_APPS } from "@soroi/mcp";
import { isLocal, liveApps } from "@soroi/suite/urls";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

// The apps the MCP reaches here: every MCP app in local dev, only live ones on soroi.dev.
export function reachableApps(): McpAppId[] {
  return MCP_APPS.filter(
    (app) => isLocal(env.SOROI_DOMAIN) || liveApps.has(app),
  );
}

export type WorkspaceAccess = {
  workspaceId: string;
  workspaceName: string;
  apps: Record<McpAppId, AccessLevel>;
};

// Every workspace of the person with the access their agents have in each app.
export async function accessOf(userId: string): Promise<WorkspaceAccess[]> {
  const [workspaces, rows] = await Promise.all([
    pool.query<{ id: string; name: string }>(
      `select w.id, w.name from auth.members m join auth.workspaces w on w.id = m.workspace_id
       where m.user_id = $1 order by lower(w.name), w.id`,
      [userId],
    ),
    pool.query<{ workspace_id: string; app: string; level: AccessLevel }>(
      `select workspace_id, app, level from mcp.access where user_id = $1`,
      [userId],
    ),
  ]);
  return workspaces.rows.map((workspace) => {
    const apps = Object.fromEntries(
      MCP_APPS.map((app) => [app, DEFAULT_ACCESS]),
    ) as Record<McpAppId, AccessLevel>;
    for (const row of rows.rows) {
      if (row.workspace_id === workspace.id && row.app in apps) {
        apps[row.app as McpAppId] = row.level;
      }
    }
    return {
      workspaceId: workspace.id,
      workspaceName: workspace.name,
      apps,
    };
  });
}

// Sets the access of one or more apps in one workspace. Only for workspaces the person is a member of.
export async function setAccess(args: {
  userId: string;
  workspaceId: string;
  apps: McpAppId[];
  level: AccessLevel;
}) {
  const { rowCount } = await pool.query(
    `insert into mcp.access (user_id, workspace_id, app, level)
     select $1, $2, app, $4 from unnest($3::text[]) as app
     where exists (select 1 from auth.members where user_id = $1 and workspace_id = $2)
     on conflict (user_id, workspace_id, app) do update set level = excluded.level, updated_at = now()`,
    [args.userId, args.workspaceId, args.apps, args.level],
  );
  return rowCount ? { ok: true as const } : { ok: false as const };
}
