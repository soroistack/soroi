import { z } from "zod/v4";

export interface GitlabConfig {
  clientId: string;
  clientSecret: string;
  baseUrl: string;
}

export interface GitlabClientOptions {
  config: GitlabConfig;
  fetch?: typeof fetch;
  now?: () => number;
}

export type GitlabCommitState =
  | "pending"
  | "running"
  | "success"
  | "failed"
  | "canceled";

const tokenSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number().optional(),
});

const projectSchema = z.object({
  id: z.number(),
  path_with_namespace: z.string(),
  default_branch: z.string().nullable().optional(),
  visibility: z.string().optional(),
  http_url_to_repo: z.string(),
});

const commitSchema = z.object({
  id: z.string(),
  message: z.string(),
  author_name: z.string().nullable().optional(),
});

// The scopes Dokkr needs: read repositories, add project webhooks, post commit statuses.
export const GITLAB_SCOPES = "api read_user";

export function createGitlabClient(options: GitlabClientOptions) {
  const doFetch = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const { config } = options;
  const base = config.baseUrl.replace(/\/+$/, "");

  async function call<T>(
    schema: z.ZodType<T>,
    path: string,
    accessToken: string,
    init: { method?: string; body?: unknown } = {},
  ): Promise<T> {
    const response = await doFetch(`${base}/api/v4${path}`, {
      method: init.method ?? "GET",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${accessToken}`,
        ...(init.body === undefined
          ? {}
          : { "content-type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    if (!response.ok) {
      throw new Error(
        `GitLab ${init.method ?? "GET"} ${path.split("?")[0]} failed with ${response.status}.`,
      );
    }
    if (response.status === 204) return schema.parse(null);
    return schema.parse(await response.json());
  }

  async function tokenRequest(body: Record<string, string>) {
    const response = await doFetch(`${base}/oauth/token`, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        ...body,
      }).toString(),
    });
    if (!response.ok) {
      throw new Error(`GitLab token request failed with ${response.status}.`);
    }
    const parsed = tokenSchema.parse(await response.json());
    return {
      accessToken: parsed.access_token,
      refreshToken: parsed.refresh_token,
      expiresAt: new Date(now() + (parsed.expires_in ?? 7200) * 1000),
    };
  }

  const project = (id: string) => `/projects/${encodeURIComponent(id)}`;

  return {
    authorizeUrl(input: { redirectUri: string; state: string }) {
      const params = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: input.redirectUri,
        response_type: "code",
        state: input.state,
        scope: GITLAB_SCOPES,
      });
      return `${base}/oauth/authorize?${params.toString()}`;
    },

    exchangeCode(input: { code: string; redirectUri: string }) {
      return tokenRequest({
        grant_type: "authorization_code",
        code: input.code,
        redirect_uri: input.redirectUri,
      });
    },

    // GitLab rotates the refresh token. The caller stores the new one before using the access token.
    refresh(refreshToken: string) {
      return tokenRequest({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      });
    },

    async currentUser(accessToken: string) {
      const found = await call(
        z.object({ id: z.number(), username: z.string() }),
        "/user",
        accessToken,
      );
      return { id: String(found.id), username: found.username };
    },

    // Projects where the user may add webhooks (Maintainer or higher).
    async listProjects(accessToken: string) {
      const projects: z.infer<typeof projectSchema>[] = [];
      for (let page = 1; page <= 10; page++) {
        const result = await call(
          z.array(projectSchema),
          `/projects?membership=true&min_access_level=40&simple=true&per_page=100&page=${page}&order_by=last_activity_at`,
          accessToken,
        );
        projects.push(...result);
        if (result.length < 100) break;
      }
      return projects.map((item) => ({
        id: String(item.id),
        fullName: item.path_with_namespace,
        defaultBranch: item.default_branch ?? null,
        private: item.visibility !== "public",
        cloneUrl: item.http_url_to_repo,
      }));
    },

    async getProject(accessToken: string, idOrPath: string) {
      const item = await call(projectSchema, project(idOrPath), accessToken);
      return {
        id: String(item.id),
        fullName: item.path_with_namespace,
        defaultBranch: item.default_branch ?? null,
        private: item.visibility !== "public",
        cloneUrl: item.http_url_to_repo,
      };
    },

    async listBranches(accessToken: string, projectId: string) {
      const names: string[] = [];
      for (let page = 1; page <= 10; page++) {
        const result = await call(
          z.array(z.object({ name: z.string() })),
          `${project(projectId)}/repository/branches?per_page=100&page=${page}`,
          accessToken,
        );
        names.push(...result.map((branch) => branch.name));
        if (result.length < 100) break;
      }
      return names;
    },

    async getCommit(accessToken: string, projectId: string, ref: string) {
      const commit = await call(
        commitSchema,
        `${project(projectId)}/repository/commits/${encodeURIComponent(ref)}`,
        accessToken,
      );
      return {
        sha: commit.id,
        message: commit.message,
        author: commit.author_name ?? null,
      };
    },

    async createProjectHook(
      accessToken: string,
      input: { projectId: string; url: string; token: string },
    ) {
      const hook = await call(
        z.object({ id: z.number() }),
        `${project(input.projectId)}/hooks`,
        accessToken,
        {
          method: "POST",
          body: {
            url: input.url,
            token: input.token,
            push_events: true,
            enable_ssl_verification: true,
          },
        },
      );
      return { id: String(hook.id) };
    },

    async deleteProjectHook(
      accessToken: string,
      input: { projectId: string; hookId: string },
    ) {
      await call(
        z.unknown(),
        `${project(input.projectId)}/hooks/${encodeURIComponent(input.hookId)}`,
        accessToken,
        { method: "DELETE" },
      );
    },

    async setCommitStatus(
      accessToken: string,
      input: {
        projectId: string;
        sha: string;
        state: GitlabCommitState;
        description: string;
        targetUrl: string;
        name: string;
      },
    ) {
      const params = new URLSearchParams({
        state: input.state,
        description: input.description.slice(0, 140),
        target_url: input.targetUrl,
        name: input.name,
      });
      await call(
        z.unknown(),
        `${project(input.projectId)}/statuses/${encodeURIComponent(input.sha)}?${params.toString()}`,
        accessToken,
        { method: "POST" },
      );
    },
  };
}

export type GitlabClient = ReturnType<typeof createGitlabClient>;
