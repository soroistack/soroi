import type { SuiteWorkspace } from "@soroi/suite";
import { StatusPage, WorkspaceSwitcher } from "@soroi/ui";
import { openWorkspace } from "~/features/accounts/session-guards";
import { useT } from "~/features/i18n/use-t";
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
  const t = useT();
  return (
    <StatusPage
      code="403"
      title={t("workspaces.notEnabledPage.deployIsNotEnabled")}
      tone="danger"
      actions={
        <div className="border-line rounded-control [&_[role=menu]]:bg-surface-solid border">
          <WorkspaceSwitcher
            workspaces={workspaces}
            currentId={workspaceId}
            domain={SOROI_DOMAIN}
            onSwitch={openWorkspace}
            reloadTo="/"
            itemNoun={{
              one: "app",
              other: "apps",
              label: (count) => t("shell.workspaceItems.appCount", { count }),
            }}
          />
        </div>
      }
    >
      <p>
        {t("workspaces.notEnabledPage.hasNoDeploySetup", { workspaceName })}
      </p>
      <p className="text-fg-subtle text-sm">
        {t("workspaces.notEnabledPage.signedInAs", { email })}
      </p>
    </StatusPage>
  );
}
