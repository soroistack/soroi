import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import { safeNextPath } from "~/features/accounts/accounts";
import { LoginForm } from "~/features/accounts/components/LoginForm";
import { getSignupState } from "~/features/accounts/session";

export const Route = createFileRoute("/login")({
  validateSearch: z.object({ next: z.string().optional().catch(undefined) }),
  beforeLoad: ({ context, search }) => {
    if (context.viewer) throw redirect({ href: safeNextPath(search.next) });
  },
  loader: () => getSignupState(),
  head: () => ({ meta: [{ title: "Log in · Glance" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { allowed } = Route.useLoaderData();
  const { next } = Route.useSearch();
  return <LoginForm signupAllowed={allowed} next={next} />;
}
