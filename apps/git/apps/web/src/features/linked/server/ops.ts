import type { ProviderAccount } from "~/features/integrations/server/provider-api";
import type { ProviderOps } from "~/features/linked/server/provider";
import { githubOps } from "~/features/linked/server/github";
import { gitlabOps } from "~/features/linked/server/gitlab";

export function providerOps(
  account: ProviderAccount,
  link: { path: string; projectId: number },
): ProviderOps {
  return account.provider === "github"
    ? githubOps(account, link.path)
    : gitlabOps(account, link.projectId || link.path);
}
