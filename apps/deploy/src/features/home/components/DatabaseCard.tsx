import type { LaunchOptions } from "~/features/projects/server/service";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Database } from "lucide-react";
import { LaunchCard } from "~/features/home/components/LaunchCard";
import { nextFreeName } from "~/features/home/home";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

interface DatabaseCardProps {
  location: LaunchOptions["locations"][number];
}

// A managed Postgres with the small preset. The password shows once on the database page.
export function DatabaseCard({ location }: DatabaseCardProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: databases } = useSuspenseQuery(
    trpc.databases.list.queryOptions(),
  );
  const database = location.database;
  const change = usePlannedChange(trpc.databases, {
    onExecuted: async ({ result }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.list.queryKey(),
      });
      const id = (result as { id?: string } | null)?.id;
      if (id) {
        await navigate({
          to: "/databases/$databaseId",
          params: { databaseId: id },
        });
      }
    },
  });

  return (
    <LaunchCard
      icon={Database}
      title="Database"
      description="Postgres with backups and point-in-time restore. Small size, private by default."
      monthlyCents={database?.monthlyCents ?? null}
      priceNote={`Not available in ${location.city} yet`}
      action={
        <Button
          size="sm"
          loading={change.planning}
          disabled={!database}
          onClick={() =>
            void change.start({
              operation: "database.create",
              input: {
                name: nextFreeName(
                  "db",
                  databases.map((entry) => entry.name),
                ),
                location: location.code,
                size: "small",
              },
            })
          }
        >
          Create database
        </Button>
      }
    >
      <ul className="text-fg-muted flex flex-col gap-1 text-[0.8125rem]">
        <li>Postgres 17, {database?.volumeGb ?? 20} GB of storage</li>
        <li>Only servers in its private network can connect</li>
        <li>The password shows once, on the database page</li>
      </ul>
      <PlanConfirmDialog change={change} confirmLabel="Create database" />
    </LaunchCard>
  );
}
