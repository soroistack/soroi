import type { NewsletterView } from "~/features/newsletters/server/service";
import { useState } from "react";
import { Button, ConfirmButton } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { LineField } from "~/features/newsletters/components/LineField";
import { MailFrame } from "~/features/newsletters/components/MailFrame";
import { SendDialog } from "~/features/newsletters/components/SendDialog";
import { TestDialog } from "~/features/newsletters/components/TestDialog";
import { useMailDraft } from "~/features/newsletters/components/use-mail-draft";
import { WidthToggle } from "~/features/newsletters/components/WidthToggle";
import { useTRPC } from "~/platform/trpc-client";

const NOTES = {
  untouched: "Click a text to change it",
  saving: "Saving",
  saved: "Saved",
  failed: "Not saved",
};

export function EditorPage({ newsletter }: { newsletter: NewsletterView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: settings } = useSuspenseQuery(trpc.settings.get.queryOptions());
  const { lines, shown, state, change, flush } = useMailDraft(newsletter);
  const [isPhone, setIsPhone] = useState(false);
  const [dialog, setDialog] = useState<{
    name: "test" | "send";
    revision: number;
  } | null>(null);
  const remove = useMutation(
    trpc.newsletters.remove.mutationOptions({
      onSuccess: async () => {
        await navigate({ to: "/newsletters" });
        await queryClient.invalidateQueries(trpc.newsletters.list.pathFilter());
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  async function open(name: "test" | "send") {
    const revision = await flush();
    if (revision !== null) setDialog({ name, revision });
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="sr-only">{lines.subject}</h1>
          <LineField
            label="Subject"
            value={lines.subject}
            onChange={(subject) => change({ subject })}
            className="font-display text-title font-medium tracking-tight"
          />
          <LineField
            label="Preview line"
            value={lines.previewText}
            onChange={(previewText) => change({ previewText })}
            className="text-fg-muted"
          />
        </div>
        <div className="-ml-4 flex gap-2 sm:ml-0">
          <Button variant="ghost" onClick={() => void open("test")}>
            Test
          </Button>
          <Button variant="primary" onClick={() => void open("send")}>
            Send
          </Button>
        </div>
      </header>
      <div className="flex flex-col gap-2">
        <div className="flex min-h-8 items-center justify-between">
          <p className="text-fg-muted text-sm" role="status">
            {NOTES[state]}
          </p>
          <WidthToggle isPhone={isPhone} onChange={setIsPhone} />
        </div>
        <MailFrame
          key={shown.revision}
          html={shown.html}
          postalAddress={settings.postalAddress}
          isPhone={isPhone}
          onWords={(mark, words) => change({ texts: { [mark]: words } })}
        />
      </div>
      <ConfirmButton
        variant="ghost"
        size="sm"
        className="self-start"
        confirmLabel="Delete for good"
        loading={remove.isPending}
        onConfirm={() => remove.mutate({ id: newsletter.id })}
      >
        Delete this draft
      </ConfirmButton>
      {dialog?.name === "test" ? (
        <TestDialog
          newsletterId={newsletter.id}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.name === "send" ? (
        <SendDialog
          newsletter={{
            id: newsletter.id,
            tags: shown.tags,
            subject: lines.subject,
            revision: dialog.revision,
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}
