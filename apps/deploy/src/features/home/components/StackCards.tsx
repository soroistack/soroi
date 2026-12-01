import type { StackOverview } from "~/features/apps/server/stack-overview";
import { useDokkrApp } from "~/features/dokkr-host/components/use-dokkr-app";
import { StackDatabaseCard } from "~/features/home/components/StackDatabaseCard";
import { StackServerCard } from "~/features/home/components/StackServerCard";

// One card per server with its load and apps, then the managed databases.
export function StackCards({ stack }: { stack: StackOverview }) {
  const dokkr = useDokkrApp();
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {stack.servers.map((server) => (
        <StackServerCard
          key={server.id}
          server={server}
          apps={stack.apps.filter((app) => app.server?.id === server.id)}
          dokkr={dokkr?.serverId === server.id ? dokkr : null}
        />
      ))}
      {stack.databases.map((database) => (
        <StackDatabaseCard key={database.id} database={database} />
      ))}
    </div>
  );
}
