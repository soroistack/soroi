import { appUrl } from "@soroi/suite";
import { LogOut } from "lucide-react";
import { Avatar } from "../display/Avatar";

// The avatar opens the profile in Soroi Account. Signing out ends the shared session for every app.
export function UserMenu({
  user,
  domain,
  onSignOut,
}: {
  user: { email: string; name: string | null };
  domain: string;
  onSignOut: () => Promise<unknown>;
}) {
  return (
    <div className="flex items-center gap-1">
      <a
        href={appUrl("account", domain, "/profile")}
        title="Your profile"
        className="rounded-control hover:bg-raised/70 flex min-w-0 items-center gap-2 p-1 lg:pr-2.5"
      >
        <Avatar name={user.name} email={user.email} />
        <span className="text-fg-muted hidden max-w-48 truncate text-sm lg:inline">
          {user.email}
        </span>
      </a>
      <button
        type="button"
        aria-label="Sign out"
        title="Sign out"
        onClick={async () => {
          await onSignOut();
          window.location.assign(appUrl("account", domain, "/login"));
        }}
        className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}
