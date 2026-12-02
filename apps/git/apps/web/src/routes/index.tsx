import { createFileRoute, redirect } from "@tanstack/react-router";
import { getSignupState } from "~/features/accounts/session";
import { accountHref } from "~/features/accounts/suite-links";
import { LandingPage } from "~/features/landing/components/LandingPage";
import { getLanding } from "~/features/landing/landing-data";
import { HomePage } from "~/features/repos/components/HomePage";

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
    await queryClient.ensureQueryData(trpc.repos.public.queryOptions());
    return { landing: await getLanding() };
  },
  head: ({ match }) =>
    match.context.suite
      ? { links: [{ rel: "canonical", href: `${match.context.suite.git}/` }] }
      : {},
  component: RouteComponent,
});

function RouteComponent() {
  const { landing } = Route.useLoaderData();
  const { signupAllowed, suite } = Route.useRouteContext();
  return landing ? (
    <LandingPage {...landing} signupAllowed={signupAllowed} suite={suite} />
  ) : (
    <HomePage />
  );
}
