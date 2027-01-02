import { landingHead } from "@soroi/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { getSignupState } from "~/features/accounts/session";
import { accountHref, accountLoginHref } from "~/features/accounts/suite-links";
import { Landing } from "~/features/landing/components/Landing";
import { LandingPage } from "~/features/landing/components/LandingPage";
import { getLanding } from "~/features/landing/landing-data";
import { landingShots } from "~/features/landing/landing-shots";
import { HomePage } from "~/features/repos/components/HomePage";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

// Logged-in people see their repositories. Visitors see the landing page. A new instance sends the first
// visitor to create the admin account. In suite mode its button goes to Soroi Account.
export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    const { suite, viewer, workspaces } = context;
    if (suite && viewer && workspaces.length === 0)
      throw redirect({ href: accountHref(suite, "/welcome") });
    if (viewer || suite) return { signupAllowed: false };
    const signup = await getSignupState();
    if (signup.firstUser) throw redirect({ to: "/signup" });
    return { signupAllowed: signup.allowed };
  },
  loader: async ({ context }) => {
    const { queryClient, trpc } = context;
    if (context.viewer) {
      await queryClient.ensureQueryData(trpc.repos.mine.queryOptions());
      return { landing: null };
    }
    if (!context.suite)
      await queryClient.ensureQueryData(trpc.repos.public.queryOptions());
    return { landing: await getLanding() };
  },
  head: ({ match }) => {
    const { suite, viewer } = match.context;
    if (!suite) return {};
    if (viewer) return { links: [{ rel: "canonical", href: `${suite.git}/` }] };
    const { meta, links } = landingHead("git", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { landing } = Route.useLoaderData();
  const { signupAllowed, suite } = Route.useRouteContext();
  if (!landing) return <HomePage />;
  return suite ? (
    <Landing {...landing} signInHref={accountLoginHref(suite, "/")} />
  ) : (
    <LandingPage {...landing} signupAllowed={signupAllowed} />
  );
}
