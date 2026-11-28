import { createFileRoute, redirect } from "@tanstack/react-router";
import { getSignupState } from "~/features/accounts/session";
import { LandingPage } from "~/features/landing/components/LandingPage";
import { getLanding } from "~/features/landing/landing-data";
import { HomePage } from "~/features/repos/components/HomePage";

// Logged-in people see their repositories. Visitors see the landing page. A new instance sends the first
// visitor to create the admin account.
export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    if (context.viewer) return { signupAllowed: false };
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
