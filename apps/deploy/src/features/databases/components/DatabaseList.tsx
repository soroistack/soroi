import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Database, Plus } from "lucide-react";
import { SharedPostgresList } from "~/features/app-databases/components/SharedPostgresList";
import { AddToAppMenu } from "~/features/apps/components/AddToAppMenu";
import { ManagedDatabaseTable } from "~/features/databases/components/ManagedDatabaseTable";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

export function DatabaseList() {
  const t = useT();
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
        title={t("databases.databaseList.databases")}
        description={t("databases.databaseList.aManagedDatabaseRuns")}
        meta={t("counts.databases|{count, plural, one {# database} other {# databases}}", { count: total })}
        actions={
          <>
            <AddToAppMenu
              label={t("databases.databaseList.addToAnApp")}
              icon={Database}
              tab="database"
            />
            <Link
              to="/databases/new"
              className={buttonVariants({ variant: "primary" })}
            >
              <Plus />
              {t("databases.databaseList.createDatabase")}
            </Link>
          </>
        }
      />
      {total === 0 ? (
        <GlassPanel brackets>
          <EmptyState
            icon={Database}
            title={t("databases.databaseList.noDatabasesYet")}
            description={t("databases.databaseList.createAManagedPostgres")}
            action={
              <Link
                to="/databases/new"
                className={buttonVariants({ variant: "primary" })}
              >
                {t("databases.databaseList.createDatabase")}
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
