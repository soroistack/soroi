import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod/v4";
import { safeRedirectPath } from "~/features/accounts/accounts";
import { AuthCard } from "~/features/accounts/components/AuthCard";
import { SignInForm } from "~/features/accounts/components/SignInForm";
import { redirectSignedIn } from "~/features/accounts/session-guards";

export const Route = createFileRoute("/sign-in")({
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: ({ search }) =>
    redirectSignedIn({ data: { redirect: search.redirect } }),
  head: () => ({ meta: [{ title: "Sign in · Soroi Translate" }] }),
  component: SignInPage,
});

function SignInPage() {
  const { redirect } = Route.useSearch();
  return (
    <AuthCard
      title="Sign in"
      footer={
        <>
          New here?{" "}
          <Link
            to="/sign-up"
            search={{ redirect }}
            className="text-accent hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <SignInForm redirect={safeRedirectPath(redirect)} />
    </AuthCard>
  );
}
