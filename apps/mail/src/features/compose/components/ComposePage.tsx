import { useRef } from "react";
import { Button } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { ComposeForm } from "~/features/compose/components/ComposeForm";
import { useBox } from "~/features/mailbox/components/use-box";
import { useGoBack } from "~/features/shell/components/use-go-back";
import { HintBar } from "~/features/shortcuts/components/HintBar";
import { useKeys } from "~/features/shortcuts/use-keys";
import { useTRPC } from "~/platform/trpc-client";

export function ComposePage() {
  const { draftId } = useParams({ from: "/_app/mail/$box/drafts/$draftId" });
  const box = useBox();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const goBack = useGoBack();
  const { data: draft } = useSuspenseQuery(
    trpc.drafts.get.queryOptions({ box, id: draftId }),
  );
  const content = useRef(draft.content);
  const drop = useMutation(
    trpc.drafts.delete.mutationOptions({
      onSettled: () =>
        Promise.all([
          queryClient.invalidateQueries(trpc.drafts.list.pathFilter()),
          queryClient.invalidateQueries(trpc.threads.counts.pathFilter()),
        ]),
    }),
  );
  const leave = () => {
    // A new mail with nothing in it leaves no draft behind.
    if (
      draft.files.length === 0 &&
      Object.values(content.current).every((value) => value === "")
    )
      drop.mutate({ box, id: draftId });
    goBack();
  };
  useKeys({ back: leave });
  return (
    <>
      <div
        data-page
        tabIndex={-1}
        className="min-h-0 flex-1 overflow-y-auto outline-none"
      >
        <div className="mx-auto flex max-w-4xl flex-col gap-2 px-2 pb-6 sm:px-6">
          <div className="flex min-h-12 items-center gap-1">
            <Button
              size="icon"
              variant="ghost"
              aria-label="Back"
              title="Back, Esc"
              onClick={leave}
            >
              <ArrowLeft />
            </Button>
            <h1 className="px-2 font-semibold">New mail</h1>
          </div>
          <ComposeForm
            key={draft.id}
            draft={draft}
            onChange={(next) => {
              content.current = next;
            }}
            onSent={goBack}
            onDeleted={goBack}
          />
        </div>
      </div>
      <HintBar ids={["send", "copies", "attach", "discard", "back"]} />
    </>
  );
}
