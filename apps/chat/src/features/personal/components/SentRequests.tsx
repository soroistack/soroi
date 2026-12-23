import { Button } from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { shortStamp } from "~/features/clock/format";
import { usePersonalChange } from "~/features/personal/components/use-personal-change";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

export function SentRequests() {
  const trpc = useTRPC();
  const session = useSession();
  const { refresh, onError } = usePersonalChange();
  const { data } = useSuspenseQuery(trpc.personal.requests.list.queryOptions());
  const withdraw = useMutation(
    trpc.personal.requests.withdraw.mutationOptions({
      onSuccess: refresh,
      onError,
    }),
  );
  if (!data.sent.length) return null;
  return (
    <section className="flex flex-col gap-1">
      <h2 className="font-display text-base font-medium tracking-tight">
        No answer yet
      </h2>
      <ul className="flex flex-col">
        {data.sent.map((request) => (
          <li key={request.id} className="flex h-10 items-center gap-3 text-sm">
            <span className="min-w-0 flex-1 truncate">{request.email}</span>
            <span className="text-fg-subtle text-caption shrink-0">
              {shortStamp(request.createdAt, session.timeZone)}
            </span>
            <Button
              size="sm"
              variant="ghost"
              disabled={withdraw.isPending}
              onClick={() => withdraw.mutate({ id: request.id })}
            >
              Take back
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
