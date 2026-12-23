import type { PartKind } from "~/features/campaigns/content";
import type { CampaignView } from "~/features/campaigns/server/service";
import { useState } from "react";
import { Button, ConfirmButton, TextField } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { AudiencePicker } from "~/features/campaigns/components/AudiencePicker";
import { EmailPreview } from "~/features/campaigns/components/EmailPreview";
import { PartEditor } from "~/features/campaigns/components/PartEditor";
import { SendDialog } from "~/features/campaigns/components/SendDialog";
import { TestDialog } from "~/features/campaigns/components/TestDialog";
import { useDraft } from "~/features/campaigns/components/use-draft";
import { newPart, PART_LABELS } from "~/features/campaigns/content";
import { sendProblems } from "~/features/campaigns/problems";
import { useTRPC } from "~/platform/trpc-client";

export function EditorPage({ campaign }: { campaign: CampaignView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: settings } = useSuspenseQuery(trpc.settings.get.queryOptions());
  const { draft, change, flush, saved } = useDraft(campaign);
  const [dialog, setDialog] = useState<"test" | "send" | null>(null);
  const problems = sendProblems(draft, settings);
  const remove = useMutation(
    trpc.campaigns.remove.mutationOptions({
      onSuccess: async () => {
        await navigate({ to: "/campaigns" });
        await queryClient.invalidateQueries(trpc.campaigns.list.pathFilter());
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  // The server sends what it has, so the last words must be there first.
  async function open(next: "test" | "send") {
    try {
      await flush();
      setDialog(next);
    } catch (error) {
      toast.error(`Not saved. ${error instanceof Error ? error.message : ""}`);
    }
  }

  function movePart(index: number, by: -1 | 1) {
    const parts = [...draft.parts];
    const [part] = parts.splice(index, 1);
    parts.splice(index + by, 0, part!);
    change({ parts });
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-title min-w-0 truncate font-medium tracking-tight">
          {draft.subject || "New campaign"}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-fg-subtle text-caption mr-2" role="status">
            {saved ? "Saved" : "Saving"}
          </span>
          <ConfirmButton
            variant="ghost"
            confirmLabel="Delete for good"
            loading={remove.isPending}
            onConfirm={() => remove.mutate({ id: campaign.id })}
          >
            Delete
          </ConfirmButton>
          <Button onClick={() => void open("test")}>Send a test</Button>
          <Button variant="primary" onClick={() => void open("send")}>
            Send
          </Button>
        </div>
      </header>
      <div className="grid gap-10 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-8">
          <div className="flex flex-col gap-4">
            <TextField
              label="Subject"
              value={draft.subject}
              maxLength={300}
              placeholder="New beans from Ethiopia"
              onChange={(event) => change({ subject: event.target.value })}
            />
            <TextField
              label="Preview line"
              value={draft.previewText}
              maxLength={300}
              placeholder="Inboxes show it after the subject"
              onChange={(event) => change({ previewText: event.target.value })}
            />
          </div>
          <AudiencePicker
            tags={draft.tags}
            onChange={(tags) => change({ tags })}
          />
          <section className="flex flex-col gap-4">
            <h2 className="text-base font-semibold">Content</h2>
            <ol className="flex flex-col gap-3">
              {draft.parts.map((part, index) => (
                <PartEditor
                  key={part.id}
                  part={part}
                  isFirst={index === 0}
                  isLast={index === draft.parts.length - 1}
                  onChange={(next) =>
                    change({
                      parts: draft.parts.map((item) =>
                        item.id === part.id ? next : item,
                      ),
                    })
                  }
                  onMove={(by) => movePart(index, by)}
                  onRemove={() =>
                    change({
                      parts: draft.parts.filter((item) => item.id !== part.id),
                    })
                  }
                />
              ))}
            </ol>
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-fg-muted mr-1 text-sm">Add</span>
              {(Object.keys(PART_LABELS) as PartKind[]).map((kind) => (
                <Button
                  key={kind}
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    change({ parts: [...draft.parts, newPart(kind)] })
                  }
                >
                  {PART_LABELS[kind]}
                </Button>
              ))}
            </div>
          </section>
        </div>
        <EmailPreview content={draft} sender={settings} />
      </div>
      {dialog === "test" ? (
        <TestDialog campaignId={campaign.id} onClose={() => setDialog(null)} />
      ) : null}
      {dialog === "send" ? (
        <SendDialog
          campaignId={campaign.id}
          tags={draft.tags}
          problems={problems}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}
