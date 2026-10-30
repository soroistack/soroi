import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { motion } from "motion/react";
import { AppCard } from "~/features/apps/components/AppCard";
import { AppsEmptyState } from "~/features/apps/components/AppsEmptyState";
import { GitConnections } from "~/features/apps/components/GitConnections";
import { useLiveApps } from "~/features/apps/components/use-live-apps";
import { useNow } from "~/features/databases/components/use-now";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { listContainer } from "~/ui/motion-presets";
import { PageHeader } from "~/ui/PageHeader";

export function AppList() {
  const trpc = useTRPC();
  const { data: apps } = useSuspenseQuery(trpc.apps.list.queryOptions());
  const now = useNow();
  useLiveApps();
  const servers = new Set(apps.flatMap((app) => app.server?.id ?? []));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Apps"
        description="Your apps, the servers they share and every deploy. Push to your branch and Orbit ships it."
        meta={
          apps.length > 0
            ? `${apps.length} ${apps.length === 1 ? "app" : "apps"} on ${servers.size} ${servers.size === 1 ? "server" : "servers"}`
            : undefined
        }
        actions={
          <Link
            to="/apps/new"
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus />
            New app
          </Link>
        }
      />
      <GitConnections />
      {apps.length === 0 ? (
        <AppsEmptyState />
      ) : (
        <motion.ul
          variants={listContainer}
          initial="hidden"
          animate="visible"
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {apps.map((app) => (
            <AppCard key={app.id} app={app} now={now} />
          ))}
        </motion.ul>
      )}
    </div>
  );
}
