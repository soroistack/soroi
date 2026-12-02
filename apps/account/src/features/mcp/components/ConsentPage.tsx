import { useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { ConsentRedirect } from "~/features/mcp/components/ConsentRedirect";
import { WorkspaceAccessSection } from "~/features/mcp/components/WorkspaceAccessSection";
import { answerConsent } from "~/features/mcp/functions";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";

const route = getRouteApi("/connect");

export function ConsentPage() {
  const page = route.useLoaderData();
  const { consent_code: consentCode } = route.useSearch();
  const [busy, setBusy] = useState<"allow" | "deny" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!page.consent.ok) {
    return (
      <AuthLayout title="Connect an agent">
        <FormError message={page.consent.message} />
      </AuthLayout>
    );
  }
  const { clientName, redirect, justRegistered } = page.consent;

  async function answer(allow: boolean) {
    setBusy(allow ? "allow" : "deny");
    setError(null);
    const result = await answerConsent({ data: { consentCode, allow } });
    if (!result.ok) {
      setBusy(null);
      return setError(result.message);
    }
    window.location.assign(result.redirectUri);
  }

  return (
    <AuthLayout
      title={`Connect ${clientName}?`}
      description="It gets the Soroi apps you allow below, as you. It can never approve paid or destructive plans in Deploy."
    >
      <div className="flex flex-col gap-3">
        <p className="text-fg-muted text-sm">
          You return to <ConsentRedirect redirect={redirect} />.{" "}
          {justRegistered
            ? "This agent registered just now. Nobody verified its name."
            : "Nobody verified this agent's name."}
        </p>
        {redirect.kind === "web" ? (
          <p className="rounded-control border-danger/30 bg-danger/5 text-fg border px-3 py-2 text-sm">
            This sends access to {redirect.label}, not to a program on your
            computer. Allow it only if you started this and know that site.
          </p>
        ) : null}
      </div>
      {page.workspace ? (
        <WorkspaceAccessSection
          key={page.workspace.workspaceId}
          workspaceId={page.workspace.workspaceId}
          workspaceName={page.workspace.workspaceName}
          levels={page.workspace.apps}
          apps={page.apps}
        />
      ) : null}
      <p className="text-fg-muted text-sm">
        {page.otherWorkspaces > 0
          ? `It also reaches your ${page.otherWorkspaces === 1 ? "other workspace" : `${page.otherWorkspaces} other workspaces`} with the settings you chose there. `
          : null}
        These settings apply to all your agents. You can change them and
        disconnect agents any time in Soroi Account, MCP.
      </p>
      {error ? <FormError message={error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          loading={busy === "allow"}
          disabled={busy !== null}
          onClick={() => void answer(true)}
        >
          Connect
        </Button>
        <Button
          variant="ghost"
          loading={busy === "deny"}
          disabled={busy !== null}
          onClick={() => void answer(false)}
        >
          Cancel
        </Button>
      </div>
    </AuthLayout>
  );
}
