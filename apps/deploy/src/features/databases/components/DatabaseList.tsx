import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Database, Plus } from "lucide-react";
import { SharedPostgresList } from "~/features/app-databases/components/SharedPostgresList";
import { AddToAppMenu } from "~/features/apps/components/AddToAppMenu";
import { ManagedDatabaseTable } from "~/features/databases/components/ManagedDatabaseTable";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

export function DatabaseList() {
  const trpc = useTRPC();
  const { data: managed } = useSuspenseQuery(
    trpc.databases.list.queryOptions(),
  );
  const { data: shared } = useSuspenseQuery(
    trpc.appDatabases.list.queryOptions(),
  );
  const total = managed.length + shared.length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Databases"
        description="A managed database runs on its own server, with backups and restore to any minute. A free Postgres runs on an app's server, one database per app."
        meta={`${total} ${total === 1 ? "database" : "databases"}`}
        actions={
          <>
            <AddToAppMenu
              label="Add to an app"
              icon={Database}
              tab="database"
            />
            <Link
              to="/databases/new"
              className={buttonVariants({ variant: "primary" })}
            >
              <Plus />
              Create database
            </Link>
          </>
        }
      />
      {total === 0 ? (
        <GlassPanel brackets>
          <EmptyState
            icon={Database}
            title="No databases yet"
            description="Create a managed Postgres on its own server, or open an app's Database tab for a free one on the app's server."
            action={
              <Link
                to="/databases/new"
                className={buttonVariants({ variant: "primary" })}
              >
                Create database
              </Link>
            }
          />
        </GlassPanel>
      ) : (
        <>
          {managed.length > 0 ? (
            <ManagedDatabaseTable databases={managed} />
          ) : null}
          {shared.length > 0 ? <SharedPostgresList /> : null}
        </>
      )}
    </div>
  );
}
