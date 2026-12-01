import { LandingPage } from "@soroi/ui";
import { accountLoginUrl } from "~/features/accounts/accounts";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  return (
    <LandingPage
      app="deploy"
      domain={SOROI_DOMAIN}
      signInHref={accountLoginUrl("/")}
      shots={landingShots}
    />
  );
}
