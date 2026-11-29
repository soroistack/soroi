import { createFileRoute, redirect } from "@tanstack/react-router";
import { SignupForm } from "~/features/accounts/components/SignupForm";
import { getSignupState } from "~/features/accounts/session";
import { accountHref } from "~/features/accounts/suite-links";

export const Route = createFileRoute("/signup")({
  beforeLoad: ({ context }) => {
    if (context.suite)
      throw redirect({ href: accountHref(context.suite, "/signup") });
  },
  head: ({ match }) => ({
    meta: [{ title: `Sign up · ${match.context.instanceName}` }],
  }),
  loader: () => getSignupState(),
  component: RouteComponent,
});

function RouteComponent() {
  const { allowed, firstUser, providers } = Route.useLoaderData();
  return (
    <SignupForm allowed={allowed} firstUser={firstUser} providers={providers} />
  );
}
