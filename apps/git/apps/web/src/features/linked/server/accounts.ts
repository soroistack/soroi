import type { Viewer } from "~/features/accounts/accounts";
import type { ProviderAccount } from "~/features/integrations/server/provider-api";
import type { Repo } from "~/features/repos/server/service";
import { providerName } from "~/features/integrations/integrations";
import { onAccountHost } from "~/features/integrations/server/provider-api";
import {
  integrationById,
  integrationsOf,
} from "~/features/integrations/server/service";

export interface Acting {
  account: ProviderAccount;
  // The account belongs to the viewer, not to the person who linked the repo.
  own: boolean;
}

const fits = (repo: Repo, row: { provider: string; baseUrl: string }) =>
  row.provider === repo.linkProvider &&
  onAccountHost(
    {
      provider: row.provider as ProviderAccount["provider"],
      baseUrl: row.baseUrl,
    },
    repo.linkUrl,
  );

// The integration that made the link. Its token fetches for everyone who can read the repo.
export async function linkAccount(repo: Repo): Promise<ProviderAccount | null> {
  if (!repo.linkIntegrationId) return null;
  const row = await integrationById(repo.linkIntegrationId);
  return row && fits(repo, row) ? row : null;
}

export const goneMessage = (repo: Repo) =>
  `The ${providerName(repo.linkProvider === "gitlab" ? "gitlab" : "github")} account that linked this repository is no longer connected. Connect it again in Settings, Integrations`;

// The viewer's own account on the original's server acts first, so the provider shows the right person
// and applies their own permissions. Without one, the account that made the link acts.
export async function actingAccount(
  repo: Repo,
  viewer: Pick<Viewer, "id"> | null,
): Promise<Acting | null> {
  if (viewer) {
    const own = (await integrationsOf(viewer.id)).find((row) =>
      fits(repo, row),
    );
    if (own) return { account: own, own: true };
  }
  const link = await linkAccount(repo);
  return link ? { account: link, own: false } : null;
}
