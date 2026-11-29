import type { SuiteWorkspace } from "@soroi/suite";
import { WorkspaceSwitcher } from "@soroi/suite";
import { openWorkspace } from "~/features/accounts/session-guards";
import { ShellMessage } from "~/features/shell/components/ShellMessage";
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
    <ShellMessage
      code="403 · no launch pad"
      title="Deploy is not enabled for this workspace"
      tone="flare"
      actions={
        <div className="border-line rounded-control [&_[role=menu]]:bg-surface-solid border">
          <WorkspaceSwitcher
            workspaces={workspaces}
            currentId={workspaceId}
            domain={SOROI_DOMAIN}
            onSwitch={openWorkspace}
            reloadTo="/"
          />
        </div>
      }
    >
      <p>
        {workspaceName} has no Deploy setup yet. Switch to a workspace that uses
        Deploy, or ask its owner to enable Deploy for it.
      </p>
      <p className="text-fg-subtle text-sm">Signed in as {email}.</p>
    </ShellMessage>
  );
}
