import type { GitProviders } from "~/features/apps/server/git-providers";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { OperationRegistry } from "~/features/operations/server/registry";
import type { ServerDeps } from "~/features/servers/server/service";
import { gitProvidersFromEnv } from "~/features/apps/server/git-providers";
import { defaultSecretBox } from "~/features/databases/server/agent-commands";

// Tests pass fakes for every outside system. Production loads them from the env on use.
export interface AppDeps extends ServerDeps {
  git?: () => Promise<GitProviders>;
  secretBox?: () => Promise<SecretBox>;
  // Dokkr's public URL, for webhooks, commit status links and CI snippets.
  baseUrl?: () => Promise<string>;
  now?: () => Date;
}

export interface LoadedAppDeps {
  git: GitProviders;
  box: SecretBox;
  baseUrl: string;
  now: () => Date;
  // The operations an app move runs after its switch (DNS). Tests pass their own.
  registry?: OperationRegistry;
}

export async function loadAppDeps(deps: AppDeps): Promise<LoadedAppDeps> {
  return {
    git: await (deps.git ?? gitProvidersFromEnv)(),
    box: await (deps.secretBox ?? defaultSecretBox)(),
    baseUrl: deps.baseUrl
      ? await deps.baseUrl()
      : (await import("~/platform/env")).env.BASE_URL,
    now: deps.now ?? (() => new Date()),
  };
}
