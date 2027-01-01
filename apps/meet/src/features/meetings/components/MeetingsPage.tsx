import type { MeetingSummary } from "~/features/meetings/server/service";
import { useState } from "react";
import { Button, PageHeader } from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CalendarClock, NotebookPen, Video } from "lucide-react";
import { toast } from "sonner";
import { JoinByCode } from "~/features/meetings/components/JoinByCode";
import { MeetingDialog } from "~/features/meetings/components/MeetingDialog";
import { MeetingRow } from "~/features/meetings/components/MeetingRow";
import { AgentSettings } from "~/features/summary/components/AgentSettings";
import { useTRPC } from "~/platform/trpc-client";

// The list refreshes in the background, so "in the call" counts stay current.
const LIVE_MS = 15_000;

type Dialog = { meeting: MeetingSummary | null } | null;

export function MeetingsPage() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { data } = useSuspenseQuery({
    ...trpc.meetings.list.queryOptions(),
    refetchInterval: LIVE_MS,
  });
  const [dialog, setDialog] = useState<Dialog>(null);
  const [agentOpen, setAgentOpen] = useState(false);
  const start = useMutation(
    trpc.meetings.create.mutationOptions({
      onSuccess: ({ code }) =>
        void navigate({ to: "/$code", params: { code } }),
      onError: (error) => toast.error(error.message),
    }),
  );
  const empty = data.upcoming.length === 0 && data.recent.length === 0;

  return (
    <>
      <PageHeader
        title="Meetings"
        description="Start a call and send the link. Guests join with a name, no account needed."
        actions={
          <>
            <Button variant="ghost" onClick={() => setAgentOpen(true)}>
              <NotebookPen />
              AI summary
            </Button>
            <Button onClick={() => setDialog({ meeting: null })}>
              <CalendarClock />
              Plan
            </Button>
            <Button
              variant="primary"
              loading={start.isPending}
              onClick={() =>
                start.mutate({
                  id: crypto.randomUUID(),
                  title: "",
                  startsAt: null,
                  endsAt: null,
                })
              }
            >
              <Video />
              New meeting
            </Button>
          </>
        }
      />
      <JoinByCode />
      {empty ? (
        <div className="rounded-panel bg-surface/70 flex flex-col items-start gap-3 px-6 py-8">
          <p className="font-medium">No meetings yet</p>
          <p className="text-fg-muted max-w-xl">
            New meeting opens a call at once. Plan one for later and put it in
            Soroi Calendar. Each meeting keeps its link, so you can use it
            again.
          </p>
        </div>
      ) : null}
      {data.upcoming.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-fg-muted text-sm font-medium">Planned</h2>
          <ul className="rounded-panel bg-surface/70 flex flex-col p-1.5">
            {data.upcoming.map((item) => (
              <MeetingRow
                key={item.id}
                item={item}
                onEdit={() => setDialog({ meeting: item })}
              />
            ))}
          </ul>
        </section>
      ) : null}
      {data.recent.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-fg-muted text-sm font-medium">Recent</h2>
          <ul className="rounded-panel bg-surface/70 flex flex-col p-1.5">
            {data.recent.map((item) => (
              <MeetingRow
                key={item.id}
                item={item}
                onEdit={() => setDialog({ meeting: item })}
              />
            ))}
          </ul>
        </section>
      ) : null}
      {agentOpen ? <AgentSettings onClose={() => setAgentOpen(false)} /> : null}
      {dialog ? (
        <MeetingDialog
          meeting={dialog.meeting}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}
