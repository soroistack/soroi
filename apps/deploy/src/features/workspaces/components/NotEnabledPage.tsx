import type { SuiteWorkspace } from "@soroi/suite";
import { StatusPage, WorkspaceSwitcher } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { openWorkspace } from "~/features/accounts/session-guards";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function NotEnabledPage({
  workspaceId,
  workspaceName,
  workspaces,
  email,
}: {
  workspaceId: string;
  workspaceName: string;
  workspaces: SuiteWorkspace[];
  email: string;
}) {
  return (
    <StatusPage
      code="403"
      title="Deploy is not enabled for this workspace"
      tone="danger"
      actions={
        <div className="border-line rounded-control [&_[role=menu]]:bg-surface-solid border">
          <WorkspaceSwitcher
            workspaces={workspaces}
            currentId={workspaceId}
            domain={SOROI_DOMAIN}
            onSwitch={openWorkspace}
            reloadTo="/"
            itemNoun={{ one: "app", other: "apps" }}
          />
        </div>
      }
    >
      <p>
        {workspaceName} has no Deploy setup yet. Switch to a workspace that uses
        Deploy, or ask its owner to enable Deploy for it.
      </p>
      <p>
        SDK keys work in every workspace.{" "}
        <Link to="/sdk-keys" className="text-ion hover:underline">
          Open SDK keys
        </Link>
      </p>
      <p className="text-fg-subtle text-sm">Signed in as {email}.</p>
    </StatusPage>
  );
}
