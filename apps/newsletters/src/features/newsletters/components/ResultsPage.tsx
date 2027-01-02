import type { ResultGroup } from "~/features/newsletters/newsletter-status";
import type { NewsletterView } from "~/features/newsletters/server/service";
import { useState } from "react";
import { Button, cn } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { MailFrame } from "~/features/newsletters/components/MailFrame";
import { PeopleList } from "~/features/newsletters/components/PeopleList";
import { StateNote } from "~/features/newsletters/components/StateNote";
import { WidthToggle } from "~/features/newsletters/components/WidthToggle";
import { RESULT_GROUPS } from "~/features/newsletters/newsletter-status";
import { useTRPC } from "~/platform/trpc-client";

type Group = ResultGroup | "unsubscribed";

const COUNTS: [Group, string][] = [
  ["delivered", RESULT_GROUPS.delivered.label],
  ["underway", RESULT_GROUPS.underway.label],
  ["bounced", RESULT_GROUPS.bounced.label],
  ["unsent", RESULT_GROUPS.unsent.label],
  ["unsubscribed", "Unsubscribed"],
  ["complained", RESULT_GROUPS.complained.label],
];

const MOVE_LABELS = {
  scheduled: { move: "unschedule", label: "Back to draft" },
  sending: { move: "pause", label: "Pause" },
  paused: { move: "resume", label: "Go on sending" },
} as const;

export function ResultsPage({ newsletter }: { newsletter: NewsletterView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: settings } = useSuspenseQuery(trpc.settings.get.queryOptions());
  const [group, setGroup] = useState<Group>();
  const [isPhone, setIsPhone] = useState(false);
  const { results, status } = newsletter;
  const move = useMutation(
    trpc.newsletters.move.mutationOptions({
      onError: (error) => toast.error(error.message),
      onSettled: () =>
        queryClient.invalidateQueries(trpc.newsletters.pathFilter()),
    }),
  );
  const next =
    status in MOVE_LABELS
      ? MOVE_LABELS[status as keyof typeof MOVE_LABELS]
      : null;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="font-display text-title font-medium tracking-tight">
            {newsletter.subject}
          </h1>
          <p className="text-fg-muted">
            <StateNote newsletter={newsletter} />
          </p>
        </div>
        {next ? (
          <Button
            className="self-start"
            loading={move.isPending}
            onClick={() => move.mutate({ id: newsletter.id, move: next.move })}
          >
            {next.label}
          </Button>
        ) : null}
      </header>
      <div className="flex items-end justify-between gap-4">
        <div className="-mx-3 flex flex-wrap gap-1">
          {status === "scheduled"
            ? null
            : COUNTS.filter(([id]) => results[id] || id === "delivered").map(
                ([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={group === id}
                    onClick={() => setGroup(group === id ? undefined : id)}
                    className={cn(
                      "rounded-control cursor-pointer px-3 py-2 text-left text-sm transition-colors",
                      group === id ? "bg-raised" : "hover:bg-raised/70",
                    )}
                  >
                    <span className="block text-xl font-medium tabular-nums">
                      {results[id]}
                    </span>
                    <span className="text-fg-muted">{label}</span>
                  </button>
                ),
              )}
        </div>
        {group ? null : <WidthToggle isPhone={isPhone} onChange={setIsPhone} />}
      </div>
      {group ? (
        <PeopleList
          key={group}
          newsletterId={newsletter.id}
          group={group}
          isMoving={results.underway > 0}
        />
      ) : (
        <MailFrame
          html={newsletter.html}
          postalAddress={settings.postalAddress}
          isPhone={isPhone}
        />
      )}
    </div>
  );
}
