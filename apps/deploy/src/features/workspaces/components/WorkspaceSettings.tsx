import { useSuspenseQuery } from "@tanstack/react-query";
import { accountUrl } from "~/features/accounts/accounts";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Badge } from "~/ui/Badge";
import { buttonVariants } from "~/ui/button-variants";
import { Card } from "~/ui/Card";

export function WorkspaceSettings() {
  const t = useT();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.workspaces.me.queryOptions());
  const { current } = data;

  return (
    <Card
      title={current.name}
      description={t("workspaces.workspaceSettings.yourServersDatabasesAnd")}
      actions={
        current.status === "suspended" ? (
          <Badge tone="danger">
            {t("workspaces.workspaceSettings.suspended")}
          </Badge>
        ) : (
          <Badge>{current.role}</Badge>
        )
      }
    >
      {current.status === "suspended" ? (
        <Alert>
          {t("workspaces.workspaceSettings.thisWorkspaceIsSuspended")}
        </Alert>
      ) : null}
      <a
        href={accountUrl("/people")}
        className={buttonVariants({ className: "self-start" })}
      >
        {t("workspaces.workspaceSettings.manageInSoroiAccount")}
      </a>
    </Card>
  );
}
