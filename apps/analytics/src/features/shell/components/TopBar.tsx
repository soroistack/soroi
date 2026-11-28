import type { Viewer } from "~/features/accounts/accounts";
import { SuiteButton } from "@soroi/suite";
import { accountUrl } from "~/features/accounts/account-links";
import { AccountMenu } from "~/features/shell/components/AccountMenu";
import { Logo } from "~/features/shell/components/Logo";
import { buttonClasses } from "~/ui/button-classes";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";

export function TopBar({ viewer }: { viewer: Viewer | null }) {
  return (
    <header className="border-line bg-canvas/75 sticky top-0 z-40 border-b backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-8">
        <SuiteButton />
        <Link href="/" className="rounded-control flex items-center gap-2.5">
          <Logo />
          <span className="font-display text-base font-medium tracking-tight">
            Soroi Analytics
          </span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          {viewer ? (
            <>
              <Link
                href="/sites/new"
                className={buttonClasses("secondary", "sm")}
              >
                <Icon name="plus" className="size-3.5" />
                Add app
              </Link>
              <AccountMenu viewer={viewer} />
            </>
          ) : (
            <Link
              href={accountUrl("/login")}
              className={buttonClasses("ghost", "sm")}
            >
              Log in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
