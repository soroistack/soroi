import type { ThreadView } from "~/features/threads/server/service";
import { Button, ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Archive, ArrowLeft, Inbox, Mail, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { LabelMenu } from "~/features/threads/components/LabelMenu";
import { useUpdateThreads } from "~/features/threads/components/use-update-threads";
import { useTRPC } from "~/platform/trpc-client";

export function ThreadHeader({ thread }: { thread: ThreadView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const search = useSearch({ from: "/_app/mail" });
  const { move, update } = useUpdateThreads();
  const toList = () => navigate({ to: "/mail", search });
  const deleteForever = useMutation(
    trpc.threads.deleteForever.mutationOptions({
      onSuccess: async () => {
        await toList();
        await queryClient.invalidateQueries(trpc.threads.pathFilter());
        toast.success("Deleted.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <header className="bg-canvas sticky top-0 z-10 flex flex-col gap-1 pt-3 pb-2">
      <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center gap-1 px-2 sm:px-5">
        <Link
          to="/mail"
          search={search}
          aria-label="Back to the list"
          className="text-fg-muted hover:text-fg hover:bg-raised rounded-control grid size-8 place-items-center transition-colors md:hidden"
        >
          <ArrowLeft className="size-4" />
        </Link>
        {thread.place === "inbox" ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              move([thread.id], "archive");
              void toList();
            }}
          >
            <Archive />
            Archive
          </Button>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => move([thread.id], "inbox")}
          >
            <Inbox />
            Move to inbox
          </Button>
        )}
        {thread.place === "trash" ? (
          <ConfirmButton
            size="sm"
            variant="ghost"
            confirmLabel="Delete, no way back"
            loading={deleteForever.isPending}
            onConfirm={() => deleteForever.mutate({ ids: [thread.id] })}
          >
            <X />
            Delete for good
          </ConfirmButton>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              move([thread.id], "trash");
              void toList();
            }}
          >
            <Trash2 />
            Trash
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={async () => {
            await toList();
            update.mutate({ ids: [thread.id], unread: true });
          }}
        >
          <Mail />
          Mark unread
        </Button>
        <LabelMenu thread={thread} />
      </div>
      <h1 className="mx-auto w-full max-w-4xl px-4 text-xl font-semibold wrap-break-word sm:px-7">
        {thread.subject || "No subject"}
      </h1>
    </header>
  );
}
