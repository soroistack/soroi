import type { GithubClient } from "~/providers/github/client";
import type { GitlabClient } from "~/providers/gitlab/client";

// The configured git providers. A missing provider is null: the UI shows "not configured".
export interface GitProviders {
  github: GithubClient | null;
  githubWebhookSecret: string;
  // True when the install callback can check the installation through the user's token.
  githubVerifiesUser: boolean;
  gitlab: GitlabClient | null;
}

export const NO_GIT_PROVIDERS: GitProviders = {
  github: null,
  githubWebhookSecret: "",
  githubVerifiesUser: false,
  gitlab: null,
};

// Loaded on use: env reads the server environment, and the operation registry imports this feature.
export async function gitProvidersFromEnv(): Promise<GitProviders> {
  const { env } = await import("~/platform/env");
  const { createGithubClient } = await import("~/providers/github/client");
  const { createGitlabClient } = await import("~/providers/gitlab/client");
  const githubReady =
    env.GITHUB_APP_ID !== "" &&
    env.GITHUB_APP_PRIVATE_KEY !== "" &&
    env.GITHUB_APP_SLUG !== "" &&
    env.GITHUB_WEBHOOK_SECRET !== "";
  const githubVerifiesUser =
    env.GITHUB_APP_CLIENT_ID !== "" && env.GITHUB_APP_CLIENT_SECRET !== "";
  return {
    github: githubReady
      ? createGithubClient({
          config: {
            appId: env.GITHUB_APP_ID,
            privateKey: env.GITHUB_APP_PRIVATE_KEY,
            slug: env.GITHUB_APP_SLUG,
            clientId: env.GITHUB_APP_CLIENT_ID,
            clientSecret: env.GITHUB_APP_CLIENT_SECRET,
          },
        })
      : null,
    githubWebhookSecret: env.GITHUB_WEBHOOK_SECRET,
    githubVerifiesUser: githubReady && githubVerifiesUser,
    gitlab:
      env.GITLAB_CLIENT_ID !== "" && env.GITLAB_CLIENT_SECRET !== ""
        ? createGitlabClient({
            config: {
              clientId: env.GITLAB_CLIENT_ID,
              clientSecret: env.GITLAB_CLIENT_SECRET,
              baseUrl: env.GITLAB_BASE_URL,
            },
          })
        : null,
  };
}
