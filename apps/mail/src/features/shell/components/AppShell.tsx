import { useEffect, useState } from "react";
import { AppHeader, buttonVariants, onOpenSuiteSwitcher } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, Outlet, useRouteContext } from "@tanstack/react-router";
import { Keyboard, Settings } from "lucide-react";
import { NewMailButton } from "~/features/compose/components/NewMailButton";
import { landingShots } from "~/features/landing/landing-shots";
import { useLiveUpdates } from "~/features/live/use-live-updates";
import { addressTabs } from "~/features/mailbox/address-tabs";
import { boxName } from "~/features/mailbox/box-name";
import { useBox } from "~/features/mailbox/components/use-box";
import { finishIntro, signOut } from "~/features/session/functions";
import { AccountTabs } from "~/features/shell/components/AccountTabs";
import { CommandPalette } from "~/features/shell/components/CommandPalette";
import { SearchBox } from "~/features/shell/components/SearchBox";
import { useShellKeys } from "~/features/shell/components/use-shell-keys";
import { focusPage } from "~/features/shortcuts/bindings";
import { KeyHelp } from "~/features/shortcuts/components/KeyHelp";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

export function AppShell() {
  const { session } = useRouteContext({ from: "/_app" });
  const trpc = useTRPC();
  const { data: accounts } = useSuspenseQuery(trpc.mailbox.list.queryOptions());
  const box = useBox();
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
            <SearchBox className="hidden w-44 lg:block 2xl:w-64" />
            <NewMailButton />
            <Link
              to="/mail/$box/settings"
              params={{ box: boxName(box) }}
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
        intro={{
          firstOpen: session.user.firstOpen,
          home: `/mail/${boxName(addressTabs(accounts)[0]!.box)}`,
          shot: landingShots.main,
          onDone: finishIntro,
        }}
        userMenuItems={[
          { label: "All keys", icon: Keyboard, onSelect: () => setHelp(true) },
        ]}
      />
      <main data-private className="flex min-h-0 flex-1 flex-col">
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
