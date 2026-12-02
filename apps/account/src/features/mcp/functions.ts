// Server functions for the MCP settings page and the agent consent page.
import { ACCESS_LEVELS, MCP_APPS } from "@soroi/mcp/apps";
import { suiteApp } from "@soroi/suite/urls";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { connectCommand } from "~/features/mcp/mcp";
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
  revokeConnection,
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

// Like the other settings pages, shows only the session's active workspace.
async function accessView(userId: string) {
  const [current, workspaces] = await Promise.all([
    auth.workspaces.current(),
    accessOf(userId),
  ]);
  const workspace =
    workspaces.find((row) => row.workspaceId === current?.workspace.id) ?? null;
  return {
    apps: reachableApps().map((id) => ({ id, name: suiteApp(id).name })),
    workspace,
    otherWorkspaces: workspaces.length - (workspace ? 1 : 0),
  };
}

export const getAgentsPage = createServerFn().handler(async () => {
  const userId = await personId();
  if (!userId) throw new Error("not_signed_in");
  const [access, connections] = await Promise.all([
    accessView(userId),
    listConnections(userId),
  ]);
  return {
    command: connectCommand(env.BASE_URL),
    ...access,
    connections,
    now: new Date(),
  };
});

const accessInput = z.object({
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
    return setAccess({ userId, ...data });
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
    const consent = parsed.success
      ? await readConsent({ consentCode: parsed.data.consentCode, userId })
      : await readConsent({ consentCode: "", userId });
    return {
      signedIn: true as const,
      consent,
      ...(await accessView(userId)),
    };
  });

export const answerConsent = createServerFn({ method: "POST" })
  .validator((data: { consentCode: string; allow: boolean }) =>
    consentInput.extend({ allow: z.boolean() }).parse(data),
  )
  .handler(async ({ data }) => {
    if (!isSameOrigin()) {
      return {
        ok: false as const,
        message: "Open this page again from your agent.",
      };
    }
    const userId = await personId();
    if (!userId) return { ok: false as const, message: "Sign in again." };
    const args = { consentCode: data.consentCode, userId };
    return data.allow ? approveConsent(args) : denyConsent(args);
  });
