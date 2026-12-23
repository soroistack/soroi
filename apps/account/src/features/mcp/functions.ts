// Server functions for the MCP settings page and the agent consent page.
import { ACCESS_LEVELS, AGENT_TARGETS } from "@soroi/mcp/apps";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { MCP_PATH } from "~/features/mcp/mcp";
import {
  accessOf,
  reachableApps,
  setAccess,
} from "~/features/mcp/server/access";
import { dropComputer, isOnline } from "~/features/mcp/server/computer-hub";
import {
  computerOf,
  connectComputer,
  disconnectComputer,
} from "~/features/mcp/server/computers";
import {
  approveConsent,
  denyConsent,
  listConnections,
  readConsent,
  renameConnection,
  revokeConnection,
  setConnectionWorkspace,
} from "~/features/mcp/server/connections";
import { targetName } from "~/features/mcp/server/routing";
import { auth } from "~/platform/auth";
import { env } from "~/platform/env";
import { isSameOrigin } from "~/platform/same-origin";

// Only a person in a browser may change what agents can do.
async function personId() {
  const current = await auth.session();
  if (!current || current.session.method === "token") return null;
  return current.user.id;
}

// The computer shows only when the person connected one.
function appList(withComputer: boolean) {
  const ids = withComputer
    ? (["computer", ...reachableApps()] as const)
    : reachableApps();
  return ids.map((id) => ({ id, name: targetName(id) }));
}

export const getAgentsPage = createServerFn().handler(async () => {
  const userId = await personId();
  if (!userId) throw new Error("not_signed_in");
  const [current, connections, computer] = await Promise.all([
    auth.workspaces.current(),
    listConnections(userId),
    computerOf(userId),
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
    apps: appList(Boolean(computer)),
    computer: computer && {
      name: computer.name,
      online: isOnline(computer.keyHash),
      tools: computer.tools.map((tool) => String(tool.title)),
    },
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
  apps: z.array(z.enum(AGENT_TARGETS)).min(1).max(AGENT_TARGETS.length),
  level: z.enum(ACCESS_LEVELS),
});

export const setAppAccess = createServerFn({ method: "POST" })
  .validator((data: z.input<typeof accessInput>) => accessInput.parse(data))
  .handler(async ({ data }) => {
    if (!isSameOrigin()) return { ok: false as const };
    const userId = await personId();
    if (!userId) return { ok: false as const };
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

export const getComputerPage = createServerFn().handler(async () => {
  const userId = await personId();
  if (!userId) return { signedIn: false as const };
  const computer = await computerOf(userId);
  return { signedIn: true as const, current: computer?.name ?? null };
});

const computerInput = z.object({
  keyHash: z.string().regex(/^[0-9a-f]{64}$/),
  name: z.string().trim().min(1).max(60),
});

export const allowComputer = createServerFn({ method: "POST" })
  .validator((data: z.input<typeof computerInput>) => computerInput.parse(data))
  .handler(async ({ data }) => {
    if (!isSameOrigin()) return { ok: false as const };
    const userId = await personId();
    if (!userId) return { ok: false as const };
    const old = await computerOf(userId);
    await connectComputer({ userId, ...data });
    if (old) dropComputer(old.keyHash);
    return { ok: true as const };
  });

export const removeComputer = createServerFn({ method: "POST" }).handler(
  async () => {
    if (!isSameOrigin()) return { ok: false as const };
    const userId = await personId();
    if (!userId) return { ok: false as const };
    const computer = await computerOf(userId);
    await disconnectComputer(userId);
    if (computer) dropComputer(computer.keyHash);
    return { ok: true as const };
  },
);

const consentInput = z.object({ consentCode: z.uuid() });

export const getConsent = createServerFn()
  .validator((data: { consentCode: string }) => data)
  .handler(async ({ data }) => {
    const userId = await personId();
    if (!userId) return { signedIn: false as const };
    const parsed = consentInput.safeParse(data);
    const [consent, current, computer] = await Promise.all([
      readConsent({
        consentCode: parsed.success ? parsed.data.consentCode : "",
        userId,
      }),
      auth.workspaces.current(),
      computerOf(userId),
    ]);
    return {
      signedIn: true as const,
      consent,
      activeWorkspaceId: current?.workspace.id ?? null,
      apps: appList(Boolean(computer)),
    };
  });

const answerInput = z.discriminatedUnion("allow", [
  consentInput.extend({ allow: z.literal(false) }),
  consentInput.extend({
    allow: z.literal(true),
    label,
    workspaceId: z.uuid(),
    levels: z.partialRecord(z.enum(AGENT_TARGETS), z.enum(ACCESS_LEVELS)),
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
    return approveConsent({
      consentCode: data.consentCode,
      userId,
      label: data.label,
      workspaceId: data.workspaceId,
      levels: data.levels,
    });
  });
