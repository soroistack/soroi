import { useSuspenseQuery } from "@tanstack/react-query";
import { accountUrl } from "~/features/accounts/accounts";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Badge } from "~/ui/Badge";
import { buttonVariants } from "~/ui/button-variants";
import { Card } from "~/ui/Card";

export function WorkspaceSettings() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.workspaces.me.queryOptions());
  const { current } = data;

  return (
    <Card
      title={current.name}
      description="Your servers, databases and invoices live in this workspace. Its name, members and invites are managed in Soroi Account."
      actions={
        current.status === "suspended" ? (
          <Badge tone="danger">Suspended</Badge>
        ) : (
          <Badge>{current.role}</Badge>
        )
      }
    >
      {current.status === "suspended" ? (
        <Alert>
          This workspace is suspended. You can view it but not change it.
          Contact support to restore it.
        </Alert>
      ) : null}
      <a
        href={accountUrl("/people")}
        className={buttonVariants({ className: "self-start" })}
      >
        Manage in Soroi Account
      </a>
    </Card>
  );
}
