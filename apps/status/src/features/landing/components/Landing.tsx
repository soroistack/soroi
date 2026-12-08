import { LandingPage } from "@soroi/ui";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  return (
    <LandingPage
      app="status"
      domain={SOROI_DOMAIN}
      signInHref={accountLoginUrl("/")}
      shots={landingShots}
    />
  );
}
