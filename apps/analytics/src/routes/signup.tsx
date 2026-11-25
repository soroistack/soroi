import { createFileRoute, redirect } from "@tanstack/react-router";
import { SignupForm } from "~/features/accounts/components/SignupForm";
import { getSignupState } from "~/features/accounts/session";

export const Route = createFileRoute("/signup")({
  beforeLoad: ({ context }) => {
    if (context.viewer) throw redirect({ to: "/" });
  },
  loader: () => getSignupState(),
  head: () => ({ meta: [{ title: "Sign up · Glance" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { allowed } = Route.useLoaderData();
  return <SignupForm allowed={allowed} />;
}
