import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthPanel } from "~/features/accounts/components/AuthPanel";
import { ForgotPasswordForm } from "~/features/accounts/components/ForgotPasswordForm";

export const Route = createFileRoute("/forgot-password")({
  staticData: { shell: false },
  head: () => ({ meta: [{ title: "Reset password · Soroi Deploy" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AuthPanel
      title="Reset your password"
      description="We send a link to your email."
      footer={
        <Link to="/sign-in" className="text-fg hover:text-ion">
          Back to sign in
        </Link>
      }
    >
      <ForgotPasswordForm />
    </AuthPanel>
  );
}
