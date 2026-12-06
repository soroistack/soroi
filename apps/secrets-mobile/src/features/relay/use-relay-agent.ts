import type { RelayPlan, RelayRequest } from "~/features/relay/relay-types";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { currentAccount } from "~/features/account/session";
import { e2e } from "~/features/api/e2e";
import { planRelay } from "~/features/relay/relay-plan";
import { readSse } from "~/features/relay/sse";

export type Waiting = { requestId: string; plan: RelayPlan };

const DECLINED = "The person declined.";

function answer(
  requestId: string,
  result: { output?: unknown; error?: string },
) {
  return e2e.relayRespond({ requestId, ...result }).catch(() => undefined);
}

function message(error: unknown) {
  return error instanceof Error ? error.message : "The phone failed.";
}

/**
 * While the vault is unlocked and the app is in front, the phone answers the person's AI agents
 * (SPEC.md "Relay"): searches and edits at once, trash and undo after the person allows them.
 */
export function useRelayAgent(unlocked: boolean) {
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [active, setActive] = useState(AppState.currentState === "active");

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) =>
      setActive(next === "active"),
    );
    return () => subscription.remove();
  }, []);

  // The event stream is a subscription to the server, so it lives in an effect.
  useEffect(() => {
    const account = currentAccount();
    if (!unlocked || !active || !account) return;
    const controller = new AbortController();

    function onRequest(request: RelayRequest) {
      let plan: RelayPlan | null;
      try {
        plan = planRelay(request);
      } catch (error) {
        void answer(request.requestId, { error: message(error) });
        return;
      }
      if (!plan) return;
      if (plan.needsApproval) {
        const next = { requestId: request.requestId, plan };
        setWaiting((list) => [...list, next]);
        return;
      }
      plan
        .run()
        .then((output) => answer(request.requestId, { output }))
        .catch((error: unknown) =>
          answer(request.requestId, { error: message(error) }),
        );
    }

    async function listen() {
      let delay = 2000;
      while (!controller.signal.aborted) {
        try {
          await readSse(
            `${account!.base}/api/relay/listen`,
            account!.token,
            controller.signal,
            (event) => {
              delay = 2000;
              if (event.event === "request")
                onRequest(JSON.parse(event.data) as RelayRequest);
              if (event.event === "done") {
                const { requestId } = JSON.parse(event.data) as {
                  requestId: string;
                };
                setWaiting((list) =>
                  list.filter((row) => row.requestId !== requestId),
                );
              }
            },
          );
        } catch (error) {
          if (controller.signal.aborted) return;
          // A removed device: this call fails the same way and signs the phone out.
          if ((error as { status?: number }).status === 401) {
            void e2e.account().catch(() => undefined);
            return;
          }
        }
        await new Promise((resolve) => setTimeout(resolve, delay));
        delay = Math.min(delay * 2, 60_000);
      }
    }

    void listen();
    return () => {
      controller.abort();
      setWaiting([]);
    };
  }, [unlocked, active]);

  const current = waiting[0] ?? null;
  const close = (requestId: string) =>
    setWaiting((list) => list.filter((row) => row.requestId !== requestId));

  return {
    current,
    allow: async (row: Waiting) => {
      close(row.requestId);
      try {
        await answer(row.requestId, { output: await row.plan.run() });
      } catch (error) {
        await answer(row.requestId, { error: message(error) });
        throw error;
      }
    },
    decline: (row: Waiting) => {
      close(row.requestId);
      void answer(row.requestId, { error: DECLINED });
    },
  };
}
