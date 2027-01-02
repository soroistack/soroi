import { RECENT_MS } from "@soroi/auth";
// Server functions for the MCP settings page and the agent consent page.
import { ACCESS_LEVELS, MCP_APPS } from "@soroi/mcp/apps";
import { suiteApp } from "@soroi/suite/urls";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { MCP_PATH } from "~/features/mcp/mcp";
import {
  accessOf,
  reachableApps,
  setAccess,
} from "~/features/mcp/server/access";
import {
  approveConsent,
  denyConsent,
  listConnections,
  readConsent,
  renameConnection,
  revokeConnection,
  setConnectionWorkspace,
} from "~/features/mcp/server/connections";
import { auth } from "~/platform/auth";
import { env } from "~/platform/env";
import { isSameOrigin } from "~/platform/same-origin";

// Only a person in a browser may change what agents can do.
async function personId() {
  const current = await auth.session();
  if (!current || current.session.method === "token") return null;
  return current.user.id;
}

async function signedInRecently() {
  const at = (await auth.session())?.reauthAt?.getTime() ?? 0;
  return Date.now() - at < RECENT_MS;
}

const CONFIRM_FIRST = { ok: false as const, confirm: true as const };

function appList() {
  return reachableApps().map((id) => ({ id, name: suiteApp(id).name }));
}

export const getAgentsPage = createServerFn().handler(async () => {
  const userId = await personId();
  if (!userId) throw new Error("not_signed_in");
  const [current, connections] = await Promise.all([
    auth.workspaces.current(),
    listConnections(userId),
  ]);
  const agents = await Promise.all(
    connections.map(async (connection) => ({
      ...connection,
      workspaces: await accessOf(userId, connection.id),
    })),
  );
  return {
    mcpUrl: `${env.BASE_URL}${MCP_PATH}`,
    activeWorkspaceName: current?.workspace.name ?? null,
    apps: appList(),
    agents,
    now: new Date(),
  };
});

const label = z
  .string()
  .trim()
  .max(60)
  .transform((value) => value || null);

const accessInput = z.object({
  connectionId: z.uuid(),
  workspaceId: z.uuid(),
  apps: z.array(z.enum(MCP_APPS)).min(1).max(MCP_APPS.length),
  level: z.enum(ACCESS_LEVELS),
});

export const setAppAccess = createServerFn({ method: "POST" })
  .validator((data: z.input<typeof accessInput>) => accessInput.parse(data))
  .handler(async ({ data }) => {
    if (!isSameOrigin()) return { ok: false as const };
    const userId = await personId();
    if (!userId) return { ok: false as const };
    const current = (await accessOf(userId, data.connectionId)).find(
      (workspace) => workspace.workspaceId === data.workspaceId,
    );
    const raises = data.apps.some(
      (app) =>
        ACCESS_LEVELS.indexOf(data.level) >
        ACCESS_LEVELS.indexOf(current?.apps[app] ?? "off"),
    );
    if (raises && !(await signedInRecently())) return CONFIRM_FIRST;
    return setAccess({ userId, ...data });
  });

const workspaceInput = z.object({ id: z.uuid(), workspaceId: z.uuid() });

export const setAgentWorkspace = createServerFn({ method: "POST" })
  .validator((data: z.input<typeof workspaceInput>) =>
    workspaceInput.parse(data),
  )
  .handler(async ({ data }) => {
    if (!isSameOrigin()) return { ok: false as const };
    const userId = await personId();
    if (!userId) return { ok: false as const };
    if (!(await signedInRecently())) return CONFIRM_FIRST;
    return setConnectionWorkspace({ userId, ...data });
  });

const renameInput = z.object({ id: z.uuid(), label });

export const renameAgent = createServerFn({ method: "POST" })
  .validator((data: z.input<typeof renameInput>) => renameInput.parse(data))
  .handler(async ({ data }) => {
    if (!isSameOrigin()) return { ok: false as const };
    const userId = await personId();
    if (!userId) return { ok: false as const };
    return renameConnection({ userId, ...data });
  });

export const revokeAgent = createServerFn({ method: "POST" })
  .validator((data: { id: string }) => z.object({ id: z.uuid() }).parse(data))
  .handler(async ({ data }) => {
    if (!isSameOrigin()) return { ok: false as const };
    const userId = await personId();
    if (!userId) return { ok: false as const };
    return revokeConnection({ userId, id: data.id });
  });

const consentInput = z.object({ consentCode: z.uuid() });

export const getConsent = createServerFn()
  .validator((data: { consentCode: string }) => data)
  .handler(async ({ data }) => {
    const userId = await personId();
    if (!userId) return { signedIn: false as const };
    const parsed = consentInput.safeParse(data);
    const [consent, current] = await Promise.all([
      readConsent({
        consentCode: parsed.success ? parsed.data.consentCode : "",
        userId,
      }),
      auth.workspaces.current(),
    ]);
    return {
      signedIn: true as const,
      recent: await signedInRecently(),
      consent,
      activeWorkspaceId: current?.workspace.id ?? null,
      apps: appList(),
    };
  });

const answerInput = z.discriminatedUnion("allow", [
  consentInput.extend({ allow: z.literal(false) }),
  consentInput.extend({
    allow: z.literal(true),
    label,
    workspaceId: z.uuid(),
    levels: z.partialRecord(z.enum(MCP_APPS), z.enum(ACCESS_LEVELS)),
  }),
]);

export const answerConsent = createServerFn({ method: "POST" })
  .validator((data: z.input<typeof answerInput>) => answerInput.parse(data))
  .handler(async ({ data }) => {
    if (!isSameOrigin()) {
      return {
        ok: false as const,
        message: "Open this page again from your agent.",
      };
    }
    const userId = await personId();
    if (!userId) return { ok: false as const, message: "Sign in again." };
    if (!data.allow) {
      return denyConsent({ consentCode: data.consentCode, userId });
    }
    if (!(await signedInRecently())) {
      return {
        ok: false as const,
        message: "Reload this page and confirm that it is you.",
      };
    }
    return approveConsent({
      consentCode: data.consentCode,
      userId,
      label: data.label,
      workspaceId: data.workspaceId,
      levels: data.levels,
    });
  });
