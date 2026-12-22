import { createAuth, password, pg } from "@soroi/auth";
import { sendCookies, tanstackStart } from "@soroi/auth/tanstack";
import { viewerColor } from "@soroi/suite";
import { appUrl, suiteOrigins } from "@soroi/suite/urls";
import { isUnlockedBrowser } from "~/features/accounts/server/browser-lock";
import { identityConnection } from "~/features/accounts/server/identity-db";
import { env } from "~/platform/env";

function buildAuth(identityPool: Parameters<typeof pg>[0]) {
  const account = (path: string) => appUrl("account", env.SOROI_DOMAIN, path);
  // Soroi Account signs people in and owns the "auth" schema. Deploy only reads the shared
  // session cookie, the user and the active workspace.
  return createAuth({
    url: env.BASE_URL,
    secret: env.AUTH_SECRET,
    db: pg(identityPool),
    framework: tanstackStart(),
    appName: "Soroi Deploy",
    methods: [password()],
    cookie: { name: "soroi", domain: env.SOROI_DOMAIN },
    trustedOrigins: suiteOrigins(env.SOROI_DOMAIN),
    pages: {
      signIn: account("/login"),
      afterSignOut: account("/login"),
      error: account("/login"),
      acceptInvite: account("/invite"),
    },
    workspaces: { roles: ["owner", "admin", "member"] },
    migrate: "manual",
  });
}

let instance: Promise<ReturnType<typeof buildAuth>> | null = null;

// Built on first use, so scripts and the agent API never need the identity settings.
export function soroiAuth() {
  instance ??= identityConnection().then(({ pool }) => buildAuth(pool));
  return instance;
}

export interface Viewer {
  user: { id: string; email: string; name: string; emailVerified: boolean };
  // `workspaceId` is the active workspace that the suite's workspace switcher sets.
  // `reauthAt` is the last sign-in or re-authentication, `providerEmail` what Google vouched for at sign-in.
  session: {
    id: string;
    method: string;
    workspaceId: string | null;
    reauthAt: Date | null;
    providerEmail: string | null;
  };
}

// The person behind a browser request, or null. Only the cookie is passed on:
// a bearer token never acts as a person in Deploy's UI API. Agents use /mcp.
export async function viewerFromHeaders(
  headers: Headers,
): Promise<Viewer | null> {
  return isUnlockedBrowser(headers) ? await sessionViewer(headers) : null;
}

// The person of the shared session cookie. Another Soroi app could have passed that cookie on, so
// this gives no access: only /unlock, the guards and /not-enabled use it.
export async function sessionViewer(headers: Headers): Promise<Viewer | null> {
  const cookie = headers.get("cookie");
  if (!cookie) return null;
  const auth = await soroiAuth();
  const api = auth.withRequest(
    new Request(env.BASE_URL, { headers: { cookie } }),
  );
  const current = await api.session();
  // A read can renew the shared session. The new cookie must go out with this response.
  sendCookies(api.headers);
  if (!current || current.session.method === "token") return null;
  return {
    user: {
      id: current.user.id,
      email: current.user.email,
      name: current.user.name ?? current.user.email,
      emailVerified: current.user.emailVerified,
    },
    session: {
      id: current.session.id,
      method: current.session.method,
      workspaceId: current.session.workspaceId,
      reauthAt: current.reauthAt ?? null,
      providerEmail: current.session.providerEmail,
    },
  };
}

/** The person's colour in a workspace, for the header avatar. */
export async function colorFromHeaders(
  headers: Headers,
  workspaceId: string | null,
  userId: string,
) {
  const cookie = headers.get("cookie");
  if (!cookie) return null;
  const auth = await soroiAuth();
  const api = auth.withRequest(
    new Request(env.BASE_URL, { headers: { cookie } }),
  );
  const color = await viewerColor(api.workspaces, workspaceId, userId);
  sendCookies(api.headers);
  return color;
}
