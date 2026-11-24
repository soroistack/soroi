import { createFileRoute } from "@tanstack/react-router";
import { SignupForm } from "~/features/accounts/components/SignupForm";
import { getSignupState } from "~/features/accounts/session";

export const Route = createFileRoute("/signup")({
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
