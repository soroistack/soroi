import { AppHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import {
  finishIntro,
  sessionQuery,
  signOut,
} from "~/features/session/functions";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function MapHeader() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const link =
    "hover:text-fg rounded-lg px-3 py-1.5 transition-colors duration-150";
  return (
    <AppHeader
      app="map"
      domain={SOROI_DOMAIN}
      actions={
        <nav className="text-fg-muted flex text-sm font-medium">
          <a href="/about" className={link}>
            About
          </a>
          <Link to="/settings" className={link}>
            Settings
          </Link>
          {session ? null : (
            <a href={accountLoginUrl("/")} className={link}>
              Sign in
            </a>
          )}
        </nav>
      }
      user={session?.user}
      onSignOut={session ? signOut : undefined}
      intro={{
        firstOpen: session?.user.firstOpen ?? false,
        shot: landingShots.main,
        onDone: finishIntro,
      }}
    />
  );
}
