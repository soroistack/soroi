import type { Db } from "@soroi/auth";
import type { AccessLevel, AgentTarget, McpAppId } from "@soroi/mcp";
import { pg } from "@soroi/auth";
import { AGENT_TARGETS, defaultAccess, MCP_APPS } from "@soroi/mcp";
import { appRuns, isLocal } from "@soroi/suite/urls";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

const main = pg(pool);

// The apps the MCP reaches here: every MCP app in local dev, only live ones on soroi.dev,
// and the SOROI_APPS list on a self-hosted suite.
export function reachableApps(): McpAppId[] {
  return MCP_APPS.filter((app) => appRuns(app, isLocal(env.SOROI_DOMAIN)));
}

export type WorkspaceAccess = {
  workspaceId: string;
  workspaceName: string;
  apps: Record<AgentTarget, AccessLevel>;
};

function defaultLevels() {
  return Object.fromEntries(
    AGENT_TARGETS.map((app) => [app, defaultAccess(app)]),
  ) as Record<AgentTarget, AccessLevel>;
}

// Every workspace of the person with what one agent may do in each app.
// Without a connection (an agent not connected yet) everything has the default access.
export async function accessOf(
  userId: string,
  connectionId: string | null,
): Promise<WorkspaceAccess[]> {
  const [workspaces, rows] = await Promise.all([
    main.query<{ id: string; name: string }>(
      `select w.id, w.name from auth.members m join auth.workspaces w on w.id = m.workspace_id
       where m.user_id = $1 order by lower(w.name), w.id`,
      [userId],
    ),
    connectionId
      ? main.query<{ workspace_id: string; app: string; level: AccessLevel }>(
          `select workspace_id, app, level from mcp.connection_access where connection_id = $1`,
          [connectionId],
        )
      : [],
  ]);
  return workspaces.map((workspace) => {
    const apps = defaultLevels();
    for (const row of rows) {
      if (row.workspace_id === workspace.id && row.app in apps) {
        apps[row.app as AgentTarget] = row.level;
      }
    }
    return { workspaceId: workspace.id, workspaceName: workspace.name, apps };
  });
}

// Sets the access of one agent for one or more apps in one workspace.
// Only for the person's own active agents and workspaces they are a member of.
export async function setAccess(
  args: {
    userId: string;
    connectionId: string;
    workspaceId: string;
    apps: AgentTarget[];
    level: AccessLevel;
  },
  db: Db = main,
) {
  const rows = await db.query(
    `insert into mcp.connection_access (connection_id, workspace_id, app, level)
     select $2, $3, app, $5 from unnest($4::text[]) as app
     where exists (select 1 from mcp.connections where id = $2 and user_id = $1 and revoked_at is null)
       and exists (select 1 from auth.members where user_id = $1 and workspace_id = $3)
     on conflict (connection_id, workspace_id, app) do update set level = excluded.level, updated_at = now()
     returning app`,
    [args.userId, args.connectionId, args.workspaceId, args.apps, args.level],
  );
  return rows.length > 0 ? { ok: true as const } : { ok: false as const };
}
