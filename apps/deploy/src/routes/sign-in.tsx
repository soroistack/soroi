import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod/v4";
import { safeRedirectPath } from "~/features/accounts/accounts";
import { AuthPanel } from "~/features/accounts/components/AuthPanel";
import { SignInForm } from "~/features/accounts/components/SignInForm";
import { SocialSignInButtons } from "~/features/accounts/components/SocialSignInButtons";
import {
  getSignInMethods,
  redirectSignedIn,
} from "~/features/accounts/session-guards";
import { Alert } from "~/ui/Alert";

export const Route = createFileRoute("/sign-in")({
  staticData: { shell: false },
  validateSearch: z.object({
    redirect: z.string().optional().catch(undefined),
    reset: z.boolean().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: "Sign in · Orbit" }] }),
  beforeLoad: async ({ search }) => {
    await redirectSignedIn({ data: { redirect: search.redirect } });
  },
  loader: () => getSignInMethods(),
  component: RouteComponent,
});

function RouteComponent() {
  const methods = Route.useLoaderData();
  const search = Route.useSearch();
  const redirect = safeRedirectPath(search.redirect);

  return (
    <AuthPanel
      title="Welcome back"
      description="Sign in to reach mission control."
      footer={
        <p>
          New to Orbit?{" "}
          <Link
            to="/sign-up"
            search={{ redirect: redirect === "/" ? undefined : redirect }}
            className="text-fg hover:text-ion"
          >
            Create an account
          </Link>
        </p>
      }
    >
      {search.reset ? (
        <Alert tone="info">
          Your password is changed. Sign in with the new one.
        </Alert>
      ) : null}
      <SocialSignInButtons methods={methods} redirect={redirect} />
      <SignInForm redirect={redirect} />
    </AuthPanel>
  );
}
