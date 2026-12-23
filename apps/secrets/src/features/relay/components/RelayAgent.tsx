import type { RelayPlan } from "~/features/relay/relay-client";
import type { RelayRequest } from "~/features/relay/relay-types";
import { useEffect, useState } from "react";
import { Button, Modal } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Bot } from "lucide-react";
import { toast } from "sonner";
import { useUnlocked } from "~/features/keys/keys-store";
import { planRelay } from "~/features/relay/relay-client";
import { trpcClient } from "~/platform/trpc-client";

type Waiting = { requestId: string; plan: RelayPlan };

const answer = (requestId: string, result: { output?: unknown; error?: string }) =>
  trpcClient.e2e.relay.respond.mutate({ requestId, ...result });

// While this tab is unlocked, it answers the person's AI agents: searches and saves right away,
// trash and undo after the person allows them. Values never leave the tab.
export function RelayAgent() {
  const unlocked = useUnlocked();
  const queryClient = useQueryClient();
  const [waiting, setWaiting] = useState<Waiting[]>([]);

  // The event stream is a subscription to the server, so it lives in an effect.
  useEffect(() => {
    if (!unlocked) return;
    const events = new EventSource("/api/relay/listen");
    events.addEventListener("request", (event) => {
      const request = JSON.parse((event as MessageEvent).data) as RelayRequest;
      planRelay(request, unlocked)
        .then(async (plan) => {
          if (plan.needsApproval) {
            setWaiting((list) => [
              ...list,
              { requestId: request.requestId, plan },
            ]);
            return;
          }
          await answer(request.requestId, { output: await plan.run() });
          if (request.tool !== "find_items") {
            await queryClient.invalidateQueries();
          }
        })
        .catch((error: unknown) =>
          answer(request.requestId, {
            error: error instanceof Error ? error.message : "The device failed.",
          }),
        );
    });
    events.addEventListener("done", (event) => {
      const { requestId } = JSON.parse((event as MessageEvent).data) as {
        requestId: string;
      };
      setWaiting((list) => list.filter((row) => row.requestId !== requestId));
    });
    return () => events.close();
  }, [unlocked, queryClient]);

  const current = waiting[0];
  if (!current) return null;

  const close = () =>
    setWaiting((list) =>
      list.filter((row) => row.requestId !== current.requestId),
    );

  return (
    <Modal
      title="An AI agent asks"
      onClose={() => {
        void answer(current.requestId, { error: "The person declined." });
        close();
      }}
    >
      <div className="flex flex-col gap-5">
        <p className="flex items-start gap-3 text-sm">
          <Bot className="text-accent size-5 shrink-0" />
          {current.plan.summary}
        </p>
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              void answer(current.requestId, { error: "The person declined." });
              close();
            }}
          >
            Decline
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              close();
              current.plan
                .run()
                .then(async (output) => {
                  await answer(current.requestId, { output });
                  await queryClient.invalidateQueries();
                  toast.success("Done");
                })
                .catch((error: unknown) => {
                  const message =
                    error instanceof Error ? error.message : "It failed.";
                  toast.error(message);
                  void answer(current.requestId, { error: message });
                });
            }}
          >
            Allow
          </Button>
        </div>
      </div>
    </Modal>
  );
}
