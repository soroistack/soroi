import { useState } from "react";
import { Button, ListFilter, matchesText, PageHeader } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Hash, Plus } from "lucide-react";
import { toast } from "sonner";
import { NewChannelDialog } from "~/features/channels/components/NewChannelDialog";
import { Sidebar } from "~/features/channels/components/Sidebar";
import { useTRPC } from "~/platform/trpc-client";

// Every channel of the workspace. On a phone it also holds the sidebar, so it is the home list there.
export function BrowsePage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data } = useSuspenseQuery(trpc.channels.browse.queryOptions());
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const join = useMutation(
    trpc.channels.join.mutationOptions({
      onSuccess: async (_result, input) => {
        await queryClient.invalidateQueries(trpc.channels.pathFilter());
        await navigate({
          to: "/c/$channelId",
          params: { channelId: input.channelId },
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const shown = data.filter((item) =>
    matchesText(query, item.name, item.topic),
  );
  const live = shown.filter((item) => !item.archivedAt);
  const archived = shown.filter((item) => item.archivedAt);

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="bg-surface/70 md:hidden">
        <Sidebar />
      </div>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
        <PageHeader
          title="All channels"
          description="Every channel in the workspace. Join one to see it in your list."
          actions={
            <>
              <ListFilter
                value={query}
                onChange={setQuery}
                placeholder="Filter channels"
              />
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Plus />
                New channel
              </Button>
            </>
          }
        />
        {query.trim() && shown.length === 0 ? (
          <p className="text-fg-subtle px-3 text-sm">
            No channel matches the filter.
          </p>
        ) : null}
        <ul className="flex flex-col gap-1">
          {live.map((item) => (
            <li
              key={item.id}
              className="rounded-control hover:bg-surface/80 flex items-center gap-3 px-3 py-2.5 transition-colors"
            >
              <Hash className="text-fg-subtle size-4 shrink-0" />
              <Link
                to="/c/$channelId"
                params={{ channelId: item.id }}
                className="flex min-w-0 flex-1 flex-col"
              >
                <span className="truncate text-sm font-semibold">
                  {item.name}
                </span>
                <span className="text-fg-subtle text-caption truncate">
                  {item.memberCount}{" "}
                  {item.memberCount === 1 ? "person" : "people"}
                  {item.topic ? ` · ${item.topic}` : ""}
                </span>
              </Link>
              {item.joined ? (
                <span className="text-fg-subtle text-caption">Joined</span>
              ) : (
                <Button
                  size="sm"
                  onClick={() => join.mutate({ channelId: item.id })}
                  disabled={join.isPending}
                >
                  Join
                </Button>
              )}
            </li>
          ))}
        </ul>
        {archived.length ? (
          <section className="flex flex-col gap-2">
            <h2 className="text-fg-subtle text-caption px-3 font-medium">
              Archived
            </h2>
            <ul className="flex flex-col gap-1">
              {archived.map((item) => (
                <li key={item.id}>
                  <Link
                    to="/c/$channelId"
                    params={{ channelId: item.id }}
                    className="rounded-control text-fg-muted hover:bg-surface/80 flex items-center gap-3 px-3 py-2 text-sm"
                  >
                    <Hash className="size-4 shrink-0" />
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      {creating ? (
        <NewChannelDialog onClose={() => setCreating(false)} />
      ) : null}
    </div>
  );
}
