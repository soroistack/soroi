import type { ResultGroup } from "~/features/campaigns/campaign-status";
import type { CampaignView } from "~/features/campaigns/server/service";
import { useState } from "react";
import { Button, cn, ListFilter } from "@soroi/ui";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { RESULT_GROUPS } from "~/features/campaigns/campaign-status";
import { CampaignChip } from "~/features/campaigns/components/CampaignChip";
import { EmailPreview } from "~/features/campaigns/components/EmailPreview";
import { RecipientRow } from "~/features/campaigns/components/RecipientRow";
import { StateNote } from "~/features/campaigns/components/StateNote";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyNote } from "~/ui/EmptyNote";

type Group = ResultGroup | "unsubscribed";

const COUNTS: [Group, string][] = [
  ["delivered", RESULT_GROUPS.delivered.label],
  ["underway", RESULT_GROUPS.underway.label],
  ["bounced", RESULT_GROUPS.bounced.label],
  ["unsent", RESULT_GROUPS.unsent.label],
  ["unsubscribed", "Unsubscribed"],
];

const MOVE_LABELS = {
  scheduled: { move: "unschedule", label: "Back to draft" },
  sending: { move: "pause", label: "Pause" },
  paused: { move: "resume", label: "Go on sending" },
} as const;

export function ResultsPage({ campaign }: { campaign: CampaignView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: settings } = useSuspenseQuery(trpc.settings.get.queryOptions());
  const [group, setGroup] = useState<Group>();
  const [query, setQuery] = useState("");
  const { results, status } = campaign;
  const { data: people = [] } = useQuery({
    ...trpc.campaigns.recipients.queryOptions({
      id: campaign.id,
      group,
      query,
    }),
    placeholderData: keepPreviousData,
    refetchInterval: results.underway ? 2_000 : false,
  });
  const move = useMutation(
    trpc.campaigns.move.mutationOptions({
      onError: (error) => toast.error(error.message),
      onSettled: () =>
        queryClient.invalidateQueries(trpc.campaigns.pathFilter()),
    }),
  );
  const next =
    status in MOVE_LABELS
      ? MOVE_LABELS[status as keyof typeof MOVE_LABELS]
      : null;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="font-display text-title font-medium tracking-tight">
            {campaign.subject}
          </h1>
          <div className="flex flex-wrap items-center gap-3">
            <CampaignChip status={status} />
            <StateNote campaign={campaign} />
          </div>
        </div>
        {next ? (
          <Button
            loading={move.isPending}
            onClick={() => move.mutate({ id: campaign.id, move: next.move })}
          >
            {next.label}
          </Button>
        ) : null}
      </header>
      <div className="grid gap-10 lg:grid-cols-2">
        {status === "scheduled" ? (
          <p className="text-fg-muted">
            The results show here once it goes out.
          </p>
        ) : (
          <section className="flex min-w-0 flex-col gap-5">
            <div className="-mx-3 flex flex-wrap gap-1">
              {COUNTS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={group === id}
                  onClick={() => setGroup(group === id ? undefined : id)}
                  className={cn(
                    "rounded-control flex min-w-24 cursor-pointer flex-col px-3 py-2 text-left transition-colors",
                    group === id ? "bg-raised" : "hover:bg-raised/60",
                  )}
                >
                  <span className="text-2xl font-semibold tabular-nums">
                    {results[id]}
                  </span>
                  <span className="text-fg-muted text-sm">{label}</span>
                </button>
              ))}
            </div>
            {results.complained ? (
              <p className="text-danger text-sm">
                {results.complained}{" "}
                {results.complained === 1 ? "person" : "people"} reported it as
                spam. They get no more mail.
              </p>
            ) : null}
            <ListFilter
              value={query}
              onChange={setQuery}
              placeholder="Find a person"
            />
            {people.length ? (
              <ul className="flex flex-col">
                {people.map((item) => (
                  <RecipientRow key={item.id} item={item} />
                ))}
              </ul>
            ) : (
              <EmptyNote>Nobody.</EmptyNote>
            )}
            {people.length === 200 ? (
              <p className="text-fg-muted text-sm">
                The first 200 people. Search to find somebody else.
              </p>
            ) : null}
          </section>
        )}
        <EmailPreview content={campaign} sender={settings} />
      </div>
    </div>
  );
}
