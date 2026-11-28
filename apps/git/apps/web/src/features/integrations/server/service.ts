import type { Viewer } from "~/features/accounts/accounts";
import type {
  Provider,
  RemoteRepo,
} from "~/features/integrations/integrations";
import type { Failure } from "~/features/repos/server/service";
import { and, asc, eq } from "drizzle-orm";
import { providerName } from "~/features/integrations/integrations";
import {
  apiBase,
  onAccountHost,
} from "~/features/integrations/server/provider-api";
import { integrations } from "~/features/integrations/server/schema";
import { db } from "~/platform/db";
import { outboundFetch } from "~/platform/outbound-fetch";

// An integration is a user's GitHub or GitLab account, connected with a personal access token.
// PlainGit uses it to list the account's repositories and to import or mirror them.

const fail = (status: Failure["status"], message: string): Failure => ({
  ok: false,
  status,
  message,
});

interface Account {
  provider: Provider;
  baseUrl: string;
  token: string;
}

function cleanBase(provider: Provider, raw: string) {
  if (provider === "github") return "https://github.com";
  if (raw.trim() === "") return "https://gitlab.com";
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.host === "") return null;
  return `${u.protocol}//${u.host}${u.pathname}`.replace(/\/+$/, "");
}

// An authorized GET to the provider's API.
async function call<T>(a: Account, path: string) {
  const name = providerName(a.provider);
  let res: Response;
  try {
    res = await outboundFetch(apiBase(a) + path, {
      headers: {
        authorization: `Bearer ${a.token}`,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(15_000),
      redirect: "error",
    });
  } catch {
    return fail(400, `Could not reach ${name}`);
  }
  if (res.status === 401 || res.status === 403)
    return fail(
      400,
      `${name} did not accept the token. Check that it is valid and can read repositories`,
    );
  if (res.status !== 200)
    return fail(400, `${name} answered ${res.status} ${res.statusText}`.trim());
  try {
    return { ok: true as const, data: (await res.json()) as T };
  } catch {
    return fail(400, `${name} sent an answer PlainGit cannot read`);
  }
}

const present = (row: typeof integrations.$inferSelect) => ({
  id: row.id,
  provider: row.provider,
  baseUrl: row.baseUrl,
  login: row.login,
  createdAt: Math.floor(row.createdAt.getTime() / 1000),
});

export type Integration = ReturnType<typeof present>;

// Checks the token with the provider and saves it. Connecting again replaces the old token.
export async function connect(
  viewer: Viewer,
  input: { provider: string; baseUrl?: string; token?: string },
) {
  const provider = input.provider;
  if (provider !== "github" && provider !== "gitlab")
    return fail(400, "Provider must be github or gitlab");
  const token = (input.token ?? "").trim();
  if (!token) return fail(400, "Paste an access token");
  const baseUrl = cleanBase(provider, input.baseUrl ?? "");
  if (!baseUrl)
    return fail(400, "Enter the GitLab address as https://gitlab.example.com");
  const me = await call<{ login?: string; username?: string }>(
    { provider, baseUrl, token },
    "/user",
  );
  if (!me.ok) return me;
  const login = `${me.data.login ?? ""}${me.data.username ?? ""}`;
  const [row] = await db
    .insert(integrations)
    .values({ userId: viewer.id, provider, baseUrl, login, token })
    .onConflictDoUpdate({
      target: [
        integrations.userId,
        integrations.provider,
        integrations.baseUrl,
      ],
      set: { login, token },
    })
    .returning();
  if (!row) throw new Error("The integration is missing.");
  return { ok: true as const, integration: present(row) };
}

export async function listIntegrations(viewer: Viewer) {
  const rows = await db
    .select()
    .from(integrations)
    .where(eq(integrations.userId, viewer.id))
    .orderBy(asc(integrations.provider), asc(integrations.baseUrl));
  return rows.map(present);
}

// Another user's integration looks missing.
export async function own(viewer: Viewer, id: number) {
  const [row] = await db
    .select()
    .from(integrations)
    .where(and(eq(integrations.id, id), eq(integrations.userId, viewer.id)))
    .limit(1);
  return row ?? null;
}

export async function disconnect(viewer: Viewer, id: number) {
  await db
    .delete(integrations)
    .where(and(eq(integrations.id, id), eq(integrations.userId, viewer.id)));
}

interface GitHubRepo {
  full_name: string;
  description: string | null;
  clone_url: string;
  html_url: string;
  default_branch: string;
  private: boolean;
}

interface GitLabProject {
  path_with_namespace: string;
  description: string | null;
  http_url_to_repo: string;
  web_url: string;
  default_branch: string | null;
  visibility: string;
}

// The account's repositories, most recently active first. The query filters by name.
export async function remoteRepos(viewer: Viewer, id: number, query: string) {
  const row = await own(viewer, id);
  if (!row) return fail(404, "Not found");
  const q = query.trim().toLowerCase();
  const out: RemoteRepo[] = [];
  if (row.provider === "github") {
    // GitHub has no name filter on this endpoint, so a few pages are read and filtered here.
    for (let page = 1; page <= 3; page++) {
      const res = await call<GitHubRepo[]>(
        row,
        `/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member&page=${page}`,
      );
      if (!res.ok) return res;
      for (const r of res.data)
        if (!q || r.full_name.toLowerCase().includes(q))
          out.push({
            provider: "github",
            fullName: r.full_name,
            description: r.description ?? "",
            cloneUrl: r.clone_url,
            webUrl: r.html_url,
            defaultBranch: r.default_branch,
            private: r.private,
          });
      if (res.data.length < 100) break;
    }
    return { ok: true as const, repos: out };
  }
  let path =
    "/projects?membership=true&simple=true&per_page=100&order_by=last_activity_at";
  if (q) path += `&search=${encodeURIComponent(q)}`;
  const res = await call<GitLabProject[]>(row, path);
  if (!res.ok) return res;
  for (const r of res.data)
    out.push({
      provider: "gitlab",
      fullName: r.path_with_namespace,
      description: r.description ?? "",
      cloneUrl: r.http_url_to_repo,
      webUrl: r.web_url,
      defaultBranch: r.default_branch ?? "",
      private: r.visibility !== "public",
    });
  return { ok: true as const, repos: out };
}

// The token of the viewer's integration for an import URL. The URL must be on the integration's
// own host, so the token never goes to another server.
export async function integrationToken(
  viewer: Viewer,
  id: number,
  rawUrl: string,
) {
  const row = await own(viewer, id);
  if (!row) return fail(404, "Not found");
  if (!onAccountHost(row, rawUrl))
    return fail(
      400,
      "That repository is not on the connected account's server",
    );
  return { ok: true as const, token: row.token };
}

export type IntegrationRow = typeof integrations.$inferSelect;

// Loads an integration with its token, without an owner check. Only a linked repo's own link uses it.
export async function integrationById(id: number) {
  const [row] = await db
    .select()
    .from(integrations)
    .where(eq(integrations.id, id))
    .limit(1);
  return row ?? null;
}

// The user's integrations with their tokens, for server-side calls on the user's behalf.
export async function integrationsOf(userId: string) {
  return db
    .select()
    .from(integrations)
    .where(eq(integrations.userId, userId))
    .orderBy(asc(integrations.id));
}
