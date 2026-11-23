import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Database } from "lucide-react";
import { SharedPostgresList } from "~/features/app-databases/components/SharedPostgresList";
import { AddToAppMenu } from "~/features/apps/components/AddToAppMenu";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

export function DatabaseList() {
  const trpc = useTRPC();
  const { data: shared } = useSuspenseQuery(
    trpc.appDatabases.list.queryOptions(),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Databases"
        description="Each app server runs one Postgres. Every app gets its own database and DATABASE_URL from the app's Database tab."
        meta={`${shared.length} ${shared.length === 1 ? "server" : "servers"}`}
        actions={
          <AddToAppMenu label="Add database" icon={Database} tab="database" />
        }
      />
      {shared.length === 0 ? (
        <GlassPanel brackets>
          <EmptyState
            icon={Database}
            title="No databases yet"
            description="Open an app, go to its Database tab and add Postgres. It is free and runs on the app's server."
            action={
              <Link
                to="/apps"
                className={buttonVariants({ variant: "primary" })}
              >
                Open apps
              </Link>
            }
          />
        </GlassPanel>
      ) : (
        <SharedPostgresList />
      )}
    </div>
  );
}
