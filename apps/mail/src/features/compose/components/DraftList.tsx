import { useEffect, useState } from "react";
import { cn } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { shortStamp } from "~/features/clock/format";
import { useBox } from "~/features/mailbox/components/use-box";
import { useSession } from "~/features/session/components/use-session";
import { focusOnOpen } from "~/features/shell/look";
import { HintBar } from "~/features/shortcuts/components/HintBar";
import { useKeys } from "~/features/shortcuts/use-keys";
import { useRowKeys } from "~/features/shortcuts/use-row-keys";
import { FolderTabs } from "~/features/threads/components/FolderTabs";
import { useTRPC } from "~/platform/trpc-client";

export function DraftList() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const box = useBox();
  const params = { box: String(box) };
  const { timeZone } = useSession();
  const { data: drafts } = useSuspenseQuery(
    trpc.drafts.list.queryOptions({ box }),
  );
  const [picked, setPicked] = useState<string | null>(null);
  const ids = drafts.map((draft) => draft.id);
  const cursor = picked && ids.includes(picked) ? picked : (ids[0] ?? null);
  const at = cursor ? ids.indexOf(cursor) : -1;
  const remove = useMutation(
    trpc.drafts.delete.mutationOptions({
      onSuccess: () => toast.success("Draft deleted."),
      onError: (error) => toast.error(error.message),
      onSettled: () =>
        Promise.all([
          queryClient.invalidateQueries(trpc.drafts.pathFilter()),
          queryClient.invalidateQueries(trpc.threads.pathFilter()),
        ]),
    }),
  );
  useRowKeys(ids, cursor, setPicked);
  useKeys({
    open: () =>
      cursor &&
      void navigate({
        to: "/mail/$box/drafts/$draftId",
        params: { ...params, draftId: cursor },
      }),
    discard: () => {
      if (!cursor) return;
      setPicked(ids[at + 1] ?? ids[at - 1] ?? null);
      remove.mutate({ box, id: cursor });
    },
    back: () => void navigate({ to: "/mail/$box", params }),
  });
  useEffect(() => {
    if (cursor)
      document
        .getElementById(`row-${cursor}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [cursor]);
  return (
    <>
      <h1 className="sr-only">Drafts</h1>
      <div className="mx-auto flex min-h-12 w-full max-w-6xl shrink-0 items-center px-3 py-2 sm:px-6">
        <FolderTabs />
      </div>
      <div
        data-page
        ref={focusOnOpen}
        tabIndex={-1}
        className="min-h-0 flex-1 overflow-y-auto outline-none"
      >
        <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col px-1 pb-4 sm:px-6">
          {drafts.length === 0 ? (
            <p className="text-fg-subtle m-auto text-sm">No drafts.</p>
          ) : null}
          <ul className="flex flex-col">
            {drafts.map((draft) => (
              <li key={draft.id} id={`row-${draft.id}`}>
                <Link
                  to="/mail/$box/drafts/$draftId"
                  params={{ ...params, draftId: draft.id }}
                  onClick={() => setPicked(draft.id)}
                  className={cn(
                    "rounded-control flex flex-wrap items-center gap-x-4 px-4 py-2.5 text-sm transition-colors outline-none md:flex-nowrap",
                    draft.id === cursor
                      ? "pointer-fine:bg-accent/12"
                      : "hover:bg-raised/60",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate md:w-56 md:flex-none">
                    {draft.content.to || "Nobody gets it yet"}
                  </span>
                  <span className="text-fg-subtle order-last w-full min-w-0 truncate md:order-none md:w-auto md:flex-1">
                    <span className="text-fg mr-3">
                      {draft.content.subject || "No subject"}
                    </span>
                    {draft.content.text.slice(0, 200)}
                  </span>
                  <span className="text-fg-subtle text-2xs shrink-0 font-mono">
                    {shortStamp(draft.updatedAt, timeZone)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <HintBar ids={["down", "up", "open", "discard", "back", "help"]} />
    </>
  );
}
