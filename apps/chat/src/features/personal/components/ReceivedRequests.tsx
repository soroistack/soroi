import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { AnswerRow } from "~/features/personal/components/AnswerRow";
import { usePersonalChange } from "~/features/personal/components/use-personal-change";
import { useTRPC } from "~/platform/trpc-client";

export function ReceivedRequests() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { refresh, onError } = usePersonalChange();
  const { data } = useSuspenseQuery(trpc.personal.requests.list.queryOptions());
  async function open(channelId: string | null) {
    await refresh();
    if (channelId)
      await navigate({ to: "/personal/$channelId", params: { channelId } });
  }
  const answer = useMutation(
    trpc.personal.requests.answer.mutationOptions({
      onSuccess: ({ channelId }) => open(channelId),
      onError,
    }),
  );
  const answerGroup = useMutation(
    trpc.personal.groups.answer.mutationOptions({
      onSuccess: (_result, input) =>
        open(input.answer === "accept" ? input.channelId : null),
      onError,
    }),
  );
  if (!data.received.length && !data.invites.length) return null;
  return (
    <section className="flex flex-col gap-1">
      <h2 className="font-display text-base font-medium tracking-tight">
        Waiting for you
      </h2>
      <ul className="flex flex-col">
        {data.received.map((request) => (
          <AnswerRow
            key={request.id}
            from={request.from}
            busy={answer.isPending}
            onAnswer={(value) =>
              answer.mutate({ id: request.id, answer: value })
            }
          >
            <p>
              <span className="font-semibold">{request.from.name}</span> wants
              to chat with you
            </p>
            <p className="text-fg-subtle text-caption break-all">
              {request.email}
            </p>
          </AnswerRow>
        ))}
        {data.invites.map((invite) => (
          <AnswerRow
            key={invite.channelId}
            from={invite.from}
            busy={answerGroup.isPending}
            onAnswer={(value) =>
              answerGroup.mutate({
                channelId: invite.channelId,
                answer: value,
              })
            }
          >
            <p>
              <span className="font-semibold">{invite.from.name}</span> invites
              you to <span className="font-semibold">{invite.name}</span>
            </p>
            <p className="text-fg-subtle text-caption">
              In the group: {invite.people.map((item) => item.name).join(", ")}
            </p>
          </AnswerRow>
        ))}
      </ul>
    </section>
  );
}
