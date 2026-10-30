import type { GitProviders } from "~/features/apps/server/git-providers";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { BackupStorageConfig } from "~/features/databases/server/service";
import type { ServerDeps } from "~/features/servers/server/service";
import { gitProvidersFromEnv } from "~/features/apps/server/git-providers";
import { defaultSecretBox } from "~/features/databases/server/agent-commands";

// Tests pass fakes for every outside system. Production loads them from the env on use.
export interface AppDeps extends ServerDeps {
  git?: () => Promise<GitProviders>;
  secretBox?: () => Promise<SecretBox>;
  // Orbit's public URL, for webhooks, commit status links and CI snippets.
  baseUrl?: () => Promise<string>;
  now?: () => Date;
  // Where the shared Postgres on app servers keeps its backups.
  backupStorage?: () => Promise<BackupStorageConfig>;
}

export interface LoadedAppDeps {
  git: GitProviders;
  box: SecretBox;
  baseUrl: string;
  now: () => Date;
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
