import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { AuthPanel } from "~/features/accounts/components/AuthPanel";
import { VerifyEmailResult } from "~/features/accounts/components/VerifyEmailResult";

export const Route = createFileRoute("/verify-email")({
  staticData: { shell: false },
  validateSearch: z.object({
    error: z.string().optional().catch(undefined),
    redirect: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: "Confirm email · Soroi Deploy" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { error, redirect } = Route.useSearch();

  return (
    <AuthPanel title={error ? "Link expired" : "Email confirmed"}>
      <VerifyEmailResult error={error} redirect={redirect} />
    </AuthPanel>
  );
}
