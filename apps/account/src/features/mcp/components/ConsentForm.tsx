import type { RedirectTarget } from "@soroi/auth";
import type { AccessLevel, AgentTarget } from "@soroi/mcp/apps";
import type { App } from "~/features/mcp/components/AppAccessRows";
import { useState } from "react";
import { AppAccessRows } from "~/features/mcp/components/AppAccessRows";
import { ConsentRedirect } from "~/features/mcp/components/ConsentRedirect";
import { WorkspaceSelect } from "~/features/mcp/components/WorkspaceSelect";
import { answerConsent } from "~/features/mcp/functions";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { TextField } from "~/ui/TextField";

type Workspace = {
  workspaceId: string;
  workspaceName: string;
  apps: Record<AgentTarget, AccessLevel>;
};

export function ConsentForm({
  consentCode,
  consent,
  apps,
  activeWorkspaceId,
}: {
  consentCode: string;
  consent: {
    clientName: string;
    redirect: RedirectTarget;
    justRegistered: boolean;
    label: string | null;
    workspaceId: string | null;
    workspaces: Workspace[];
  };
  apps: App[];
  activeWorkspaceId: string | null;
}) {
  const { clientName, redirect, justRegistered, workspaces } = consent;
  const [label, setLabel] = useState(consent.label ?? "");
  const [workspaceId, setWorkspaceId] = useState(
    consent.workspaceId ??
      activeWorkspaceId ??
      workspaces[0]?.workspaceId ??
      null,
  );
  const [levels, setLevels] = useState(() =>
    Object.fromEntries(
      workspaces.map((workspace) => [workspace.workspaceId, workspace.apps]),
    ),
  );
  const [busy, setBusy] = useState<"allow" | "deny" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = workspaceId ? levels[workspaceId] : undefined;

  function change(ids: AgentTarget[], level: AccessLevel) {
    if (!workspaceId || !shown) return;
    setLevels({
      ...levels,
      [workspaceId]: {
        ...shown,
        ...Object.fromEntries(ids.map((id) => [id, level])),
      },
    });
  }

  async function answer(allow: boolean) {
    setBusy(allow ? "allow" : "deny");
    setError(null);
    const result =
      allow && workspaceId && shown
        ? await answerConsent({
            data: { consentCode, allow, label, workspaceId, levels: shown },
          })
        : await answerConsent({ data: { consentCode, allow: false } });
    if (!result.ok) {
      setBusy(null);
      return setError(result.message);
    }
    window.location.assign(result.redirectUri);
  }

  return (
    <AuthLayout
      title={`Connect ${clientName}?`}
      description="It gets the Soroi apps you allow below in one workspace, as you. It can never approve paid or destructive plans in Deploy."
    >
      <div className="flex flex-col gap-3">
        <p className="text-fg-muted text-sm">
          You return to <ConsentRedirect redirect={redirect} />.{" "}
          {justRegistered
            ? "This agent registered just now. Nobody verified its name."
            : "Nobody verified this agent's name."}
        </p>
        {redirect.kind === "web" ? (
          <p className="rounded-control bg-danger/10 text-fg px-3 py-2 text-sm">
            This sends access to {redirect.label}, not to a program on your
            computer. Allow it only if you started this and know that site.
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <TextField
          label="Name"
          value={label}
          maxLength={60}
          placeholder={clientName}
          onChange={(event) => setLabel(event.target.value)}
        />
        <p className="text-fg-muted text-caption">
          Optional. Tells two logins of {clientName} apart, for example{" "}
          {clientName} work.
        </p>
      </div>
      {workspaces.length === 0 ? (
        <FormError message="You are not in any workspace yet. Create one in Soroi Account first." />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium">Workspace</span>
            <WorkspaceSelect
              workspaces={workspaces}
              value={workspaceId}
              disabled={busy !== null}
              onChange={setWorkspaceId}
            />
          </div>
          {shown ? (
            <div className="rounded-panel bg-surface divide-line -mx-4 flex flex-col divide-y sm:mx-0">
              <AppAccessRows
                name="consent"
                apps={apps}
                levels={shown}
                disabled={busy !== null}
                onChange={change}
              />
            </div>
          ) : null}
        </div>
      )}
      <p className="text-fg-muted text-sm">
        This agent works only in the workspace you pick. You can change the
        workspace, what it may do and disconnect it any time in Soroi Account,
        MCP, without connecting again.
      </p>
      {error ? <FormError message={error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          loading={busy === "allow"}
          disabled={busy !== null || !shown}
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
