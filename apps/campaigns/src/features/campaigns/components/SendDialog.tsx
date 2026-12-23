import { useState } from "react";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function SendDialog({
  campaignId,
  tags,
  problems,
  onClose,
}: {
  campaignId: string;
  tags: string[];
  problems: string[];
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [isLater, setIsLater] = useState(false);
  const [time, setTime] = useState("");
  const { data: audience } = useQuery({
    ...trpc.contacts.audience.queryOptions({ tags }),
    staleTime: 0,
  });
  const schedule = useMutation(
    trpc.campaigns.schedule.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(trpc.campaigns.pathFilter());
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  if (problems.length) {
    return (
      <Modal title="Not ready yet" onClose={onClose}>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
        <Button autoFocus className="self-end" onClick={onClose}>
          Back to the campaign
        </Button>
      </Modal>
    );
  }

  const people = audience?.mailable ?? 0;
  const left = [
    audience?.blocked
      ? `${audience.blocked} unsubscribed, bounced or reported spam`
      : "",
    audience?.noConsent ? `${audience.noConsent} never agreed to get mail` : "",
  ].filter(Boolean);
  return (
    <Modal
      title={
        audience
          ? `Send to ${people} ${people === 1 ? "person" : "people"}`
          : "Send"
      }
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          schedule.mutate({
            id: campaignId,
            at: isLater ? new Date(time) : null,
          });
        }}
      >
        {left.length ? (
          <p className="text-fg-muted text-sm">Left out: {left.join(", ")}.</p>
        ) : null}
        <fieldset className="flex flex-col gap-3 text-sm">
          <legend className="sr-only">When</legend>
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="radio"
              name="when"
              autoFocus
              checked={!isLater}
              onChange={() => setIsLater(false)}
              className="accent-accent size-4"
            />
            Now
          </label>
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="radio"
              name="when"
              checked={isLater}
              onChange={() => setIsLater(true)}
              className="accent-accent size-4"
            />
            Later
          </label>
          {isLater ? (
            <input
              type="datetime-local"
              aria-label="Time to send"
              required
              value={time}
              onChange={(event) => setTime(event.target.value)}
              className={cn(inputClasses, "h-10 max-w-64")}
            />
          ) : null}
        </fieldset>
        <Button
          type="submit"
          variant="primary"
          className="self-end"
          disabled={!people}
          loading={schedule.isPending}
        >
          {isLater ? "Schedule" : "Send now"}
        </Button>
      </form>
    </Modal>
  );
}
