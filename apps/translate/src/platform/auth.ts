import { createAuth, password, pg } from "@soroi/auth";
import { sendCookies, tanstackStart } from "@soroi/auth/tanstack";
import { viewerColor } from "@soroi/suite";
import { suiteOrigins } from "@soroi/suite/urls";
import { accountUrl } from "~/platform/account-links";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

// Soroi Account signs people in and owns the "auth" schema of this database.
// Translate only reads the shared session cookie, the user and the active workspace.
export const auth = createAuth({
  url: env.BASE_URL,
  secret: env.AUTH_SECRET,
  db: pg(pool),
  framework: tanstackStart(),
  appName: "Soroi Translate",
  methods: [password()],
  // Account sends the auth e-mails.
  email: false,
  cookie: { name: "soroi", domain: env.SOROI_DOMAIN },
  trustedOrigins: suiteOrigins(env.SOROI_DOMAIN),
  pages: {
    signIn: accountUrl("/login"),
    afterSignOut: accountUrl("/login"),
    error: accountUrl("/login"),
    acceptInvite: accountUrl("/invite"),
  },
  workspaces: { roles: ["owner", "admin", "member"] },
  migrate: "manual",
});

/** The signed-in user and active workspace for a request, or null when signed out. */
export async function viewerFromHeaders(headers: Headers) {
  const api = auth.withRequest(new Request(env.BASE_URL, { headers }));
  const user = await api.user();
  // A read can renew the shared session. The new cookie must go out with this response.
  sendCookies(api.headers);
  if (!user) return null;
  const current = await api.workspaces.current();
  return {
    id: user.id,
    email: user.email,
    name: user.name ?? user.email,
    workspaceId: current?.workspace.id ?? null,
    workspaceName: current?.workspace.name ?? null,
  };
}

export type Viewer = NonNullable<Awaited<ReturnType<typeof viewerFromHeaders>>>;

/** The person's workspaces with their role, for the workspace switcher. */
export async function workspacesFromHeaders(headers: Headers) {
  const api = auth.withRequest(new Request(env.BASE_URL, { headers }));
  const rows = await api.workspaces.list();
  sendCookies(api.headers);
  return rows.map((row) => ({
    id: row.workspace.id,
    name: row.workspace.name,
    role: row.role,
  }));
}

/** The person's colour in the active workspace, for the header avatar. */
export async function colorFromHeaders(headers: Headers, viewer: Viewer) {
  const api = auth.withRequest(new Request(env.BASE_URL, { headers }));
  const color = await viewerColor(
    api.workspaces,
    viewer.workspaceId,
    viewer.id,
  );
  sendCookies(api.headers);
  return color;
}
