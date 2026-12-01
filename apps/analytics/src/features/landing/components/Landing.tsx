import { LandingPage } from "@soroi/ui";
import { accountLoginUrl } from "~/features/accounts/account-links";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  return (
    <LandingPage
      app="analytics"
      domain={SOROI_DOMAIN}
      signInHref={accountLoginUrl("/")}
      shots={landingShots}
    />
  );
}
