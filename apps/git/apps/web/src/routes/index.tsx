import { createFileRoute, redirect } from "@tanstack/react-router";
import { getSignupState } from "~/features/accounts/session";
import { accountHref, accountLoginHref } from "~/features/accounts/suite-links";
import { LandingPage } from "~/features/landing/components/LandingPage";
import { getLanding } from "~/features/landing/landing-data";
import { HomePage } from "~/features/repos/components/HomePage";

// Logged-in people see their repositories. Visitors see the landing page. A new instance sends the first
// visitor to create the admin account. Suite mode has no landing page: visitors go to Soroi Account.
export const Route = createFileRoute("/")({
  beforeLoad: async ({ context, location }) => {
    const { suite, viewer, workspaces } = context;
    if (suite && !viewer)
      throw redirect({ href: accountLoginHref(suite, location.href) });
    if (suite && workspaces.length === 0)
      throw redirect({ href: accountHref(suite, "/welcome") });
    if (viewer) return { signupAllowed: false };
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
  component: RouteComponent,
});

function RouteComponent() {
  const { landing } = Route.useLoaderData();
  const { signupAllowed } = Route.useRouteContext();
  return landing ? (
    <LandingPage {...landing} signupAllowed={signupAllowed} />
  ) : (
    <HomePage />
  );
}
