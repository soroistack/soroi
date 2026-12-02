import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { AuthPanel } from "~/features/accounts/components/AuthPanel";
import { requireUser } from "~/features/accounts/session-guards";
import { ConsentForm } from "~/features/mcp/components/ConsentForm";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";

export const Route = createFileRoute("/oauth/consent")({
  staticData: { shell: false },
  validateSearch: z.object({
    consent_code: z.string().catch(""),
  }),
  head: () => ({ meta: [{ title: "Connect an agent · Soroi Deploy" }] }),
  beforeLoad: ({ location }) =>
    requireUser({ data: { redirect: location.href } }),
  loaderDeps: ({ search }) => ({ consentCode: search.consent_code }),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.mcp.consentRequest.queryOptions({
          consentCode: deps.consentCode || "missing",
        }),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.workspaces.me.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const trpc = useTRPC();
  const { consent_code: consentCode } = Route.useSearch();
  const { data: request } = useSuspenseQuery(
    trpc.mcp.consentRequest.queryOptions({
      consentCode: consentCode || "missing",
    }),
  );

  if (!request.ok) {
    return (
      <AuthPanel title="Connect an agent">
        <Alert>{request.message}</Alert>
      </AuthPanel>
    );
  }

  return (
    <AuthPanel
      title={`Connect ${request.clientName}`}
      description="Choose what this agent may do in Soroi Deploy."
    >
      <ConsentForm
        consentCode={consentCode}
        clientName={request.clientName}
        redirect={request.redirect}
        justRegistered={request.justRegistered}
        current={request.current}
      />
    </AuthPanel>
  );
}
