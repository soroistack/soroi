import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import { loginErrors, safeNextPath } from "~/features/accounts/accounts";
import { LoginForm } from "~/features/accounts/components/LoginForm";
import { getSignupState } from "~/features/accounts/session";
import { accountLoginHref } from "~/features/accounts/suite-links";

export const Route = createFileRoute("/login")({
  validateSearch: z.object({
    next: z.string().optional().catch(undefined),
    error: z.string().optional().catch(undefined),
  }),
  beforeLoad: ({ context, search }) => {
    if (context.viewer) throw redirect({ href: safeNextPath(search.next) });
    if (context.suite)
      throw redirect({
        href: accountLoginHref(context.suite, safeNextPath(search.next)),
      });
  },
  loader: () => getSignupState(),
  head: ({ match }) => ({
    meta: [{ title: `Log in · ${match.context.instanceName}` }],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { allowed, providers } = Route.useLoaderData();
  const { next, error } = Route.useSearch();
  return (
    <LoginForm
      signupAllowed={allowed}
      next={next}
      providers={providers}
      error={(error && loginErrors[error]) ?? ""}
    />
  );
}
