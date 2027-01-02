import type { CampaignView } from "~/features/campaigns/server/service";
import { useState } from "react";
import { Button, buttonVariants, cn, inputClasses, Modal } from "@soroi/ui";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { TagPicker } from "~/features/campaigns/components/TagPicker";
import { sendProblem } from "~/features/campaigns/problems";
import { useTRPC } from "~/platform/trpc-client";

const peopleCount = (count: number) =>
  `${count} ${count === 1 ? "person" : "people"}`;

export function SendDialog({
  campaign,
  onClose,
}: {
  campaign: Pick<CampaignView, "id" | "revision" | "subject" | "tags">;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: settings } = useSuspenseQuery(trpc.settings.get.queryOptions());
  const { data: known = [] } = useQuery(trpc.contacts.tags.queryOptions());
  const [tags, setTags] = useState(campaign.tags);
  const [isLater, setIsLater] = useState(false);
  const [time, setTime] = useState("");
  const { data: audience } = useQuery({
    ...trpc.contacts.audience.queryOptions({ tags }),
    staleTime: 0,
    placeholderData: keepPreviousData,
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
  const problem = sendProblem(campaign.subject, settings);

  if (problem) {
    return (
      <Modal title="Not ready yet" onClose={onClose}>
        <p>{problem}</p>
        {campaign.subject.trim() ? (
          <Link
            to="/settings"
            className={cn(buttonVariants({ variant: "primary" }), "self-end")}
          >
            Open settings
          </Link>
        ) : null}
      </Modal>
    );
  }

  const people = audience?.mailable ?? 0;
  const leftOut = (audience?.blocked ?? 0) + (audience?.noConsent ?? 0);
  return (
    <Modal title="Send" onClose={onClose}>
      <form
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          schedule.mutate({
            id: campaign.id,
            revision: campaign.revision,
            tags,
            at: isLater ? new Date(time) : null,
          });
        }}
      >
        <div className="flex flex-col gap-2">
          <TagPicker known={known} tags={tags} onChange={setTags} />
          <p className="text-fg-muted text-sm">
            {leftOut
              ? `${peopleCount(leftOut)} left out: unsubscribed, bounced or never agreed.`
              : "Everybody here agreed to get your mail."}
          </p>
        </div>
        <fieldset className="flex min-h-10 flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <legend className="sr-only">When</legend>
          {[false, true].map((later) => (
            <label
              key={String(later)}
              className="flex cursor-pointer items-center gap-2"
            >
              <input
                type="radio"
                name="when"
                checked={isLater === later}
                onChange={() => setIsLater(later)}
                className="accent-accent size-4"
              />
              {later ? "Later" : "Now"}
            </label>
          ))}
          {isLater ? (
            <input
              type="datetime-local"
              aria-label="Time to send"
              required
              value={time}
              onChange={(event) => setTime(event.target.value)}
              className={cn(inputClasses, "h-10 w-auto")}
            />
          ) : null}
        </fieldset>
        <Button
          type="submit"
          variant="primary"
          autoFocus
          className="self-end"
          disabled={!people}
          loading={schedule.isPending}
        >
          {people
            ? `${isLater ? "Schedule for" : "Send to"} ${peopleCount(people)}`
            : "Nobody to send to"}
        </Button>
      </form>
    </Modal>
  );
}
