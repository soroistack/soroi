import { suiteLinks } from "@soroi/suite";
import { getRouteApi, useRouteContext } from "@tanstack/react-router";
import { AppTile } from "~/features/apps/components/AppTile";
import { TwoFactorNotice } from "~/features/security/components/TwoFactorNotice";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { PageHeader } from "~/ui/PageHeader";

const route = getRouteApi("/_app/");

export function AppsPage() {
  const { session } = useRouteContext({ from: "/_app" });
  const twoFactor = route.useLoaderData();
  const links = suiteLinks("account", SOROI_DOMAIN).filter(
    (link) => link.id !== "account",
  );
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-8">
      <PageHeader
        title="Your apps"
        description={`You are signed in to every app as ${session.user.email}. They all show the ${session.workspace?.name ?? ""} workspace.`}
      />
      {twoFactor.enabled ? null : <TwoFactorNotice />}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((link) => (
          <AppTile key={link.id} link={link} />
        ))}
      </ul>
    </div>
  );
}
