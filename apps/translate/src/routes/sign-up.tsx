import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod/v4";
import { safeRedirectPath } from "~/features/accounts/accounts";
import { AuthCard } from "~/features/accounts/components/AuthCard";
import { SignUpForm } from "~/features/accounts/components/SignUpForm";
import { redirectSignedIn } from "~/features/accounts/session-guards";

export const Route = createFileRoute("/sign-up")({
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: ({ search }) =>
    redirectSignedIn({ data: { redirect: search.redirect } }),
  head: () => ({ meta: [{ title: "Create account · Soroi Translate" }] }),
  component: SignUpPage,
});

function SignUpPage() {
  const { redirect } = Route.useSearch();
  return (
    <AuthCard
      title="Create an account"
      footer={
        <>
          Have an account?{" "}
          <Link
            to="/sign-in"
            search={{ redirect }}
            className="text-accent hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm redirect={safeRedirectPath(redirect)} />
    </AuthCard>
  );
}
