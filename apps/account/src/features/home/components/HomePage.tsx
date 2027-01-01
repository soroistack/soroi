import { useAppList } from "@soroi/ui";
import { getRouteApi, Link, useRouteContext } from "@tanstack/react-router";
import { AppTile } from "~/features/apps/components/AppTile";
import { StatusCell } from "~/features/home/components/StatusCell";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { Avatar } from "~/ui/Avatar";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { Page } from "~/ui/Page";

const route = getRouteApi("/_app/");

const ROLE_LABEL = { owner: "Owner", admin: "Admin", member: "Member" };

export function HomePage() {
  const { session } = useRouteContext({ from: "/_app" });
  const home = route.useLoaderData();
  const { user } = session;
  const firstName =
    user.name?.trim().split(/\s+/)[0] || user.email.split("@")[0];
  const { links, folded, setExpanded } = useAppList(
    "account",
    SOROI_DOMAIN,
    user.pinnedApps,
  );
  const role = session.role as keyof typeof ROLE_LABEL | null;

  return (
    <Page>
      <header className="flex items-center gap-4 sm:gap-5">
        <Avatar
          name={user.name}
          email={user.email}
          className="bg-accent text-accent-ink size-14 border-0 text-base sm:size-16 sm:text-lg"
        />
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-display text-title font-medium tracking-tight">
            Hi, {firstName}
          </h1>
          <p className="text-fg-muted break-words">
            Signed in as {user.email} in every Soroi app.
          </p>
        </div>
      </header>

      <div className="rounded-panel border-line bg-surface shadow-highlight divide-line grid overflow-hidden border max-sm:divide-y sm:grid-cols-3 sm:divide-x">
        <StatusCell
          to="/workspace"
          label="Workspace"
          value={session.workspace?.name}
          detail={`${role ? ROLE_LABEL[role] : "Member"}, ${home.memberCount} ${home.memberCount === 1 ? "person" : "people"}`}
        />
        <StatusCell
          to="/security"
          label="Two-factor sign-in"
          value={home.twoFactorEnabled ? "On" : "Off"}
          detail={
            home.twoFactorEnabled
              ? "A code from your phone guards each sign-in."
              : "Recommended. Set it up in two minutes."
          }
        />
        <StatusCell
          to="/security"
          label="Signed-in devices"
          value={home.sessionCount}
          detail="See where you are signed in."
        />
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="font-display text-base font-medium tracking-tight">
              Your apps
            </h2>
            <p className="text-fg-muted text-sm">
              They all open in {session.workspace?.name}. Switch the workspace
              at the top to change it everywhere.
            </p>
          </div>
          <Link to="/import" className={buttonVariants({ size: "sm" })}>
            Bring your data
          </Link>
        </div>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {links.map((link) => (
            <AppTile key={link.id} link={link} />
          ))}
        </ul>
        {folded ? (
          <Button
            variant="ghost"
            className="self-center"
            onClick={() => setExpanded(true)}
          >
            More apps
          </Button>
        ) : null}
      </section>
    </Page>
  );
}
