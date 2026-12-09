import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { motion } from "motion/react";
import { AppCard } from "~/features/apps/components/AppCard";
import { AppsEmptyState } from "~/features/apps/components/AppsEmptyState";
import { GitConnections } from "~/features/apps/components/GitConnections";
import { useLiveApps } from "~/features/apps/components/use-live-apps";
import { useNow } from "~/features/databases/components/use-now";
import { DokkrAppCard } from "~/features/dokkr-host/components/DokkrAppCard";
import { useDokkrApp } from "~/features/dokkr-host/components/use-dokkr-app";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { listContainer } from "~/ui/motion-presets";
import { PageHeader } from "~/ui/PageHeader";

export function AppList() {
  const t = useT();
  const trpc = useTRPC();
  const { data: apps } = useSuspenseQuery(trpc.apps.list.queryOptions());
  const { data: suggestions } = useSuspenseQuery(
    trpc.apps.limitSuggestions.queryOptions(),
  );
  const suggestionOf = new Map(
    suggestions.apps.map((entry) => [entry.appId, entry]),
  );
  const now = useNow();
  useLiveApps();
  const dokkr = useDokkrApp();
  const dokkrShown = dokkr?.serverId ? dokkr : null;
  const servers = new Set([
    ...apps.flatMap((app) => app.server?.id ?? []),
    ...(dokkrShown?.serverId ? [dokkrShown.serverId] : []),
  ]);
  const count = apps.length + (dokkrShown ? 1 : 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("apps.appList.apps")}
        description={t("apps.appList.yourAppsTheServers")}
        meta={
          count > 0
            ? `${count} ${count === 1 ? "app" : "apps"} on ${servers.size} ${servers.size === 1 ? "server" : "servers"}`
            : undefined
        }
        actions={
          <Link
            to="/apps/new"
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus />
            {t("apps.appList.newApp")}
          </Link>
        }
      />
      <GitConnections />
      {count === 0 ? (
        <AppsEmptyState />
      ) : (
        <motion.ul
          variants={listContainer}
          initial="hidden"
          animate="visible"
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {dokkrShown ? <DokkrAppCard dokkr={dokkrShown} now={now} /> : null}
          {apps.map((app) => (
            <AppCard
              key={app.id}
              app={app}
              now={now}
              suggestion={suggestionOf.get(app.id)}
            />
          ))}
        </motion.ul>
      )}
    </div>
  );
}
