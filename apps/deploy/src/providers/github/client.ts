import { z } from "zod/v4";
import { createAppJwt } from "~/providers/github/app-jwt";
import { sealedBox } from "~/providers/github/sealed-box";

export interface GithubAppConfig {
  appId: string;
  privateKey: string;
  slug: string;
  // Optional. With them, the install callback checks that the user can see the installation.
  clientId: string;
  clientSecret: string;
}

export interface GithubClientOptions {
  config: GithubAppConfig;
  fetch?: typeof fetch;
  apiBase?: string;
  webBase?: string;
  now?: () => number;
}

export type CommitState = "pending" | "success" | "failure" | "error";

const installationSchema = z.object({
  id: z.number(),
  account: z.object({ login: z.string(), type: z.string() }).nullable(),
  created_at: z.string(),
});

const tokenSchema = z.object({ token: z.string(), expires_at: z.string() });

const repoSchema = z.object({
  id: z.number(),
  full_name: z.string(),
  default_branch: z.string(),
  private: z.boolean(),
  clone_url: z.string(),
});

const commitSchema = z.object({
  sha: z.string(),
  commit: z.object({
    message: z.string(),
    author: z.object({ name: z.string() }).nullable(),
  }),
});

export function createGithubClient(options: GithubClientOptions) {
  const doFetch = options.fetch ?? fetch;
  const apiBase = options.apiBase ?? "https://api.github.com";
  const webBase = options.webBase ?? "https://github.com";
  const now = options.now ?? Date.now;
  const { config } = options;

  async function call<T>(
    schema: z.ZodType<T>,
    path: string,
    auth: string,
    init: { method?: string; body?: unknown } = {},
  ): Promise<T> {
    const response = await doFetch(`${apiBase}${path}`, {
      method: init.method ?? "GET",
      headers: {
        accept: "application/vnd.github+json",
        authorization: auth,
        "x-github-api-version": "2022-11-28",
        "user-agent": "Dokkr",
        ...(init.body === undefined
          ? {}
          : { "content-type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    if (!response.ok) {
      // The body may echo request data. Only the status leaves this function.
      throw new Error(
        `GitHub ${init.method ?? "GET"} ${path.split("?")[0]} failed with ${response.status}.`,
      );
    }
    // 204 and some 201 answers have no body.
    const text = await response.text();
    return schema.parse(text ? JSON.parse(text) : null);
  }

  function appAuth() {
    return `Bearer ${createAppJwt({ appId: config.appId, privateKey: config.privateKey, nowMs: now() })}`;
  }

  function repoPath(fullName: string) {
    return fullName
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/");
  }

  return {
    installUrl(state: string) {
      return `${webBase}/apps/${encodeURIComponent(config.slug)}/installations/new?state=${encodeURIComponent(state)}`;
    },

    async getInstallation(installationId: string) {
      const found = await call(
        installationSchema,
        `/app/installations/${encodeURIComponent(installationId)}`,
        appAuth(),
      );
      return {
        id: String(found.id),
        accountLogin: found.account?.login ?? "unknown",
        accountType: found.account?.type ?? "User",
        createdAt: new Date(found.created_at),
      };
    },

    // Short-lived (1 h). Callers use it at once and never store it.
    async createInstallationToken(
      installationId: string,
      scope: {
        repositoryIds?: number[];
        readOnly?: boolean;
        secretsWrite?: boolean;
      } = {},
    ) {
      const body: Record<string, unknown> = {};
      if (scope.repositoryIds) body.repository_ids = scope.repositoryIds;
      if (scope.readOnly) body.permissions = { contents: "read" };
      if (scope.secretsWrite) body.permissions = { secrets: "write" };
      const minted = await call(
        tokenSchema,
        `/app/installations/${encodeURIComponent(installationId)}/access_tokens`,
        appAuth(),
        { method: "POST", body },
      );
      return { token: minted.token, expiresAt: new Date(minted.expires_at) };
    },

    async listRepos(installationToken: string) {
      const repos: z.infer<typeof repoSchema>[] = [];
      for (let page = 1; page <= 10; page++) {
        const result = await call(
          z.object({ repositories: z.array(repoSchema) }),
          `/installation/repositories?per_page=100&page=${page}`,
          `Bearer ${installationToken}`,
        );
        repos.push(...result.repositories);
        if (result.repositories.length < 100) break;
      }
      return repos.map((repo) => ({
        id: String(repo.id),
        fullName: repo.full_name,
        defaultBranch: repo.default_branch,
        private: repo.private,
        cloneUrl: repo.clone_url,
      }));
    },

    async listBranches(installationToken: string, fullName: string) {
      const names: string[] = [];
      for (let page = 1; page <= 10; page++) {
        const result = await call(
          z.array(z.object({ name: z.string() })),
          `/repos/${repoPath(fullName)}/branches?per_page=100&page=${page}`,
          `Bearer ${installationToken}`,
        );
        names.push(...result.map((branch) => branch.name));
        if (result.length < 100) break;
      }
      return names;
    },

    async getRepo(installationToken: string, fullName: string) {
      const repo = await call(
        repoSchema,
        `/repos/${repoPath(fullName)}`,
        `Bearer ${installationToken}`,
      );
      return {
        id: String(repo.id),
        fullName: repo.full_name,
        defaultBranch: repo.default_branch,
        private: repo.private,
        cloneUrl: repo.clone_url,
      };
    },

    // ref is a branch name or a commit SHA.
    async getCommit(installationToken: string, fullName: string, ref: string) {
      const commit = await call(
        commitSchema,
        `/repos/${repoPath(fullName)}/commits/${encodeURIComponent(ref)}`,
        `Bearer ${installationToken}`,
      );
      return {
        sha: commit.sha,
        message: commit.commit.message,
        author: commit.commit.author?.name ?? null,
      };
    },

    async createCommitStatus(
      installationToken: string,
      input: {
        fullName: string;
        sha: string;
        state: CommitState;
        description: string;
        targetUrl: string;
        context: string;
      },
    ) {
      await call(
        z.unknown(),
        `/repos/${repoPath(input.fullName)}/statuses/${encodeURIComponent(input.sha)}`,
        `Bearer ${installationToken}`,
        {
          method: "POST",
          body: {
            state: input.state,
            description: input.description.slice(0, 140),
            target_url: input.targetUrl,
            context: input.context,
          },
        },
      );
    },

    // Creates or replaces a repository Actions secret. The value leaves Dokkr only sealed to the
    // repository's public key.
    async setActionsSecret(
      installationToken: string,
      input: { fullName: string; name: string; value: string },
    ) {
      const publicKey = await call(
        z.object({ key_id: z.string(), key: z.string() }),
        `/repos/${repoPath(input.fullName)}/actions/secrets/public-key`,
        `Bearer ${installationToken}`,
      );
      const sealed = sealedBox(
        new TextEncoder().encode(input.value),
        Buffer.from(publicKey.key, "base64"),
      );
      await call(
        z.unknown(),
        `/repos/${repoPath(input.fullName)}/actions/secrets/${encodeURIComponent(input.name)}`,
        `Bearer ${installationToken}`,
        {
          method: "PUT",
          body: {
            encrypted_value: Buffer.from(sealed).toString("base64"),
            key_id: publicKey.key_id,
          },
        },
      );
    },

    // The user-to-server token from "request user authorization during installation".
    // Used once to list the user's installations, then dropped.
    async exchangeUserCode(code: string) {
      const response = await doFetch(`${webBase}/login/oauth/access_token`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "user-agent": "Dokkr",
        },
        body: JSON.stringify({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
        }),
      });
      if (!response.ok) {
        throw new Error(`GitHub code exchange failed with ${response.status}.`);
      }
      const parsed = z
        .object({ access_token: z.string().optional() })
        .parse(await response.json());
      return parsed.access_token ?? null;
    },

    async userInstallationIds(userToken: string) {
      const result = await call(
        z.object({ installations: z.array(z.object({ id: z.number() })) }),
        "/user/installations?per_page=100",
        `Bearer ${userToken}`,
      );
      return result.installations.map((item) => String(item.id));
    },
  };
}

export type GithubClient = ReturnType<typeof createGithubClient>;
