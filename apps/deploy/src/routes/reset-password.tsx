import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { AuthPanel } from "~/features/accounts/components/AuthPanel";
import { ResetPasswordForm } from "~/features/accounts/components/ResetPasswordForm";

export const Route = createFileRoute("/reset-password")({
  staticData: { shell: false },
  validateSearch: z.object({
    token: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: "New password · Soroi Deploy" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { token } = Route.useSearch();

  return (
    <AuthPanel title="Choose a new password">
      <ResetPasswordForm token={token} />
    </AuthPanel>
  );
}
