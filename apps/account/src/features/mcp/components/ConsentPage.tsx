import { getRouteApi } from "@tanstack/react-router";
import { ConsentForm } from "~/features/mcp/components/ConsentForm";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { FormError } from "~/ui/FormError";

const route = getRouteApi("/connect");

export function ConsentPage() {
  const page = route.useLoaderData();
  const { consent_code: consentCode } = route.useSearch();

  if (!page.consent.ok) {
    return (
      <AuthLayout title="Connect an agent">
        <FormError message={page.consent.message} />
      </AuthLayout>
    );
  }
  return (
    <ConsentForm
      consentCode={consentCode}
      consent={page.consent}
      apps={page.apps}
      activeWorkspaceId={page.activeWorkspaceId}
    />
  );
}
