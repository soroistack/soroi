import { useEffect, useState } from "react";
import { AppHeader, buttonVariants, onOpenSuiteSwitcher } from "@soroi/ui";
import { Link, Outlet, useRouteContext } from "@tanstack/react-router";
import { Keyboard, Settings } from "lucide-react";
import { NewMailButton } from "~/features/compose/components/NewMailButton";
import { useLiveUpdates } from "~/features/live/use-live-updates";
import { useBox } from "~/features/mailbox/components/use-box";
import { signOut } from "~/features/session/functions";
import { AccountTabs } from "~/features/shell/components/AccountTabs";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SearchBox } from "~/features/shell/components/SearchBox";
import { useShellKeys } from "~/features/shell/components/use-shell-keys";
import { focusPage } from "~/features/shortcuts/bindings";
import { KeyHelp } from "~/features/shortcuts/components/KeyHelp";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  const box = useBox();
  // Null while the command list is closed, else the text it opens with.
  const [commands, setCommands] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  useLiveUpdates();
  useShellKeys({ openCommands: setCommands, openHelp: () => setHelp(true) });
  useEffect(() => onOpenSuiteSwitcher(() => setCommands("")), []);
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
        app="mail"
        domain={SOROI_DOMAIN}
        nav={<AccountTabs />}
        mobileNav={<AccountTabs />}
        actions={
          <>
            <SearchBox className="hidden w-44 lg:block xl:w-64" />
            <NewMailButton />
            <Link
              to="/mail/$box/settings"
              params={{ box: String(box) }}
              aria-label="Settings"
              title="Settings"
              className={buttonVariants({ variant: "ghost", size: "icon" })}
            >
              <Settings />
            </Link>
          </>
        }
        user={session.user}
        onSignOut={signOut}
        userMenuItems={[
          { label: "All keys", icon: Keyboard, onSelect: () => setHelp(true) },
        ]}
      />
      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet />
      </main>
      {commands === null ? null : (
        <CommandPalette
          startText={commands}
          pinnedApps={session.user.pinnedApps}
          onClose={() => setCommands(null)}
        />
      )}
      {help ? (
        <KeyHelp
          onClose={() => {
            setHelp(false);
            requestAnimationFrame(focusPage);
          }}
        />
      ) : null}
    </div>
  );
}
