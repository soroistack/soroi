import type { AppDatabaseView } from "~/features/app-databases/server/service";
import { Link } from "@tanstack/react-router";
import { Unlink } from "lucide-react";
import { DatabaseAccessFacts } from "~/features/app-databases/components/DatabaseAccessFacts";
import { DatabasePlanButton } from "~/features/app-databases/components/DatabasePlanButton";
import { Card } from "~/ui/Card";

type Access = AppDatabaseView["sharing"]["uses"][number];

// Access between apps' databases on one server, made by an agent with share_app_database.
export function DatabaseSharingCard({ data }: { data: AppDatabaseView }) {
  const { uses, usedBy } = data.sharing;
  if (uses.length === 0 && usedBy.length === 0) return null;
  const endable = (status: Access["status"]) =>
    status === "ready" || status === "failed";

  return (
    <Card
      title="Shared databases"
      description="Each app with access has its own login role. The role owns no tables: the database's app or its owner grants what it may read. Ending access drops the role and deletes no data."
    >
      <ul className="divide-line flex flex-col divide-y">
        {uses.map((access) => (
          <li
            key={access.id}
            className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
          >
            <span className="flex min-w-0 flex-col gap-1">
              <span className="text-fg text-sm">
                {data.appName} uses the database{" "}
                <code className="font-mono">{access.database}</code> of{" "}
                <Link
                  to="/apps/$appId"
                  params={{ appId: access.fromAppId }}
                  search={{ tab: "database" }}
                  className="underline underline-offset-2"
                >
                  {access.fromAppName}
                </Link>
              </span>
              <DatabaseAccessFacts access={access} />
            </span>
            <DatabasePlanButton
              request={{
                operation: "app.unshare_database",
                input: { appId: data.appId, fromAppId: access.fromAppId },
              }}
              label={
                <>
                  <Unlink />
                  End access
                </>
              }
              variant="ghost"
              disabled={!endable(access.status)}
              confirmLabel="End access"
              done="Access is ending. The role goes and no data is deleted."
            />
          </li>
        ))}
        {usedBy.map((access) => (
          <li
            key={access.id}
            className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
          >
            <span className="flex min-w-0 flex-col gap-1">
              <span className="text-fg text-sm">
                <Link
                  to="/apps/$appId"
                  params={{ appId: access.appId }}
                  search={{ tab: "database" }}
                  className="underline underline-offset-2"
                >
                  {access.appName}
                </Link>{" "}
                uses this database
              </span>
              <DatabaseAccessFacts access={access} />
            </span>
            <DatabasePlanButton
              request={{
                operation: "app.unshare_database",
                input: { appId: access.appId, fromAppId: data.appId },
              }}
              label={
                <>
                  <Unlink />
                  End access
                </>
              }
              variant="ghost"
              disabled={!endable(access.status)}
              confirmLabel="End access"
              done="Access is ending. The role goes and no data is deleted."
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}
