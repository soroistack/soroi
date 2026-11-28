import { suiteLinks } from "@soroi/suite";
import { useRouteContext } from "@tanstack/react-router";
import { AppTile } from "~/features/apps/components/AppTile";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { PageHeader } from "~/ui/PageHeader";

export function AppsPage() {
  const { session } = useRouteContext({ from: "/_app" });
  const links = suiteLinks("account", SOROI_DOMAIN).filter(
    (link) => link.id !== "account",
  );
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-8">
      <PageHeader
        title="Your apps"
        description={`You are signed in to every app as ${session.user.email}. They all show the ${session.workspace?.name ?? ""} workspace.`}
      />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((link) => (
          <AppTile key={link.id} link={link} />
        ))}
      </ul>
    </div>
  );
}
