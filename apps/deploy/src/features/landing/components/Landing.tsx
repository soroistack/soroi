import { buttonVariants, LandingPage } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { accountLoginUrl } from "~/features/accounts/accounts";
import { useT } from "~/features/i18n/use-t";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const t = useT();
  return (
    <LandingPage
      app="deploy"
      domain={SOROI_DOMAIN}
      signInHref={accountLoginUrl("/")}
      shots={landingShots}
      extraAction={
        <Link
          to="/database-hosting"
          className={buttonVariants({
            variant: "ghost",
            className: "h-11 px-4 text-base",
          })}
        >
          {t("landing.landing.databaseHosting")}
        </Link>
      }
    />
  );
}
