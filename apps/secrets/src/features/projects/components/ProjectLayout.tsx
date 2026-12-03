import { Avatar } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, Outlet, useParams } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";
import { personName } from "~/ui/person-name";

const TAB =
  "rounded-control text-fg-muted hover:text-fg data-[status=active]:text-fg data-[status=active]:bg-raised/70 px-3 py-1.5 text-sm transition-colors";

export function ProjectLayout() {
  const trpc = useTRPC();
  const { projectId } = useParams({ from: "/_app/p/$projectId" });
  const { data } = useSuspenseQuery(
    trpc.access.people.queryOptions({ projectId }),
  );
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Link to="/" className="text-fg-subtle hover:text-fg text-caption">
            Projects
          </Link>
          <h1 className="font-display text-title font-medium tracking-tight">
            {data.project.name}
          </h1>
        </div>
        <Link
          to="/p/$projectId/access"
          params={{ projectId }}
          className="flex items-center -space-x-1.5"
          title={data.active.map((row) => personName(row)).join(", ")}
        >
          {data.active.slice(0, 6).map((row) => (
            <Avatar
              key={row.userId}
              name={row.name}
              email={row.email}
              color={row.color}
              className="ring-canvas ring-2"
            />
          ))}
          {data.active.length > 6 ? (
            <span className="text-fg-subtle text-caption pl-3">
              +{data.active.length - 6}
            </span>
          ) : null}
        </Link>
      </div>
      <nav className="border-line flex gap-1 border-b pb-2">
        <Link
          to="/p/$projectId"
          params={{ projectId }}
          activeOptions={{ exact: true }}
          className={TAB}
        >
          Secrets
        </Link>
        <Link to="/p/$projectId/access" params={{ projectId }} className={TAB}>
          Access
          {data.rotation.length > 0
            ? ` · ${data.rotation.length} to rotate`
            : ""}
        </Link>
        <Link
          to="/p/$projectId/activity"
          params={{ projectId }}
          className={TAB}
        >
          Activity
        </Link>
      </nav>
      <Outlet />
    </main>
  );
}
