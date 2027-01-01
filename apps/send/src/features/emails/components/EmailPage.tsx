import { ConfirmButton } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMoment } from "~/features/clock/use-moment";
import { EmailBody } from "~/features/emails/components/EmailBody";
import { EventItem } from "~/features/emails/components/EventItem";
import { Fact } from "~/features/emails/components/Fact";
import { StatusChip } from "~/features/emails/components/StatusChip";
import { useIsAdmin } from "~/features/session/use-is-admin";
import { useTRPC } from "~/platform/trpc-client";
import { Page } from "~/ui/Page";
import { Section } from "~/ui/Section";

const route = getRouteApi("/_app/emails/$emailId");

export function EmailPage() {
  const { emailId } = route.useParams();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const moment = useMoment();
  const isAdmin = useIsAdmin();
  const { data: mail } = useSuspenseQuery({
    ...trpc.emails.get.queryOptions({ id: emailId }),
    refetchInterval: 5_000,
  });
  const cancel = useMutation(
    trpc.emails.cancel.mutationOptions({
      onSuccess: () => toast.success("Canceled."),
      onError: (error) => toast.error(error.message),
      onSettled: () => queryClient.invalidateQueries(trpc.emails.pathFilter()),
    }),
  );
  const waiting = mail.status === "queued";

  return (
    <Page
      title={mail.subject || "(no subject)"}
      actions={
        <>
          <StatusChip status={mail.status} />
          {waiting && isAdmin ? (
            <ConfirmButton
              size="sm"
              confirmLabel="Cancel it"
              loading={cancel.isPending}
              onConfirm={() => cancel.mutate({ id: mail.id })}
            >
              Cancel sending
            </ConfirmButton>
          ) : null}
        </>
      }
    >
      <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        <Fact label="From">{mail.from}</Fact>
        <Fact label="To">{mail.to.join(", ")}</Fact>
        {mail.cc.length ? <Fact label="Cc">{mail.cc.join(", ")}</Fact> : null}
        {mail.bcc.length ? (
          <Fact label="Bcc">{mail.bcc.join(", ")}</Fact>
        ) : null}
        {mail.replyTo.length ? (
          <Fact label="Replies to">{mail.replyTo.join(", ")}</Fact>
        ) : null}
        <Fact label="Sent with">{mail.keyName ?? "Test from Soroi Send"}</Fact>
        {mail.tags.length ? (
          <Fact label="Tags">
            {mail.tags.map((tag) => `${tag.name}: ${tag.value}`).join(", ")}
          </Fact>
        ) : null}
      </dl>

      <Section title="What happened">
        <ol className="flex flex-col gap-4">
          <EventItem
            title="Accepted"
            at={mail.createdAt}
            time={moment(mail.createdAt)}
          />
          {mail.events.map((event) => (
            <EventItem
              key={event.id}
              title={event.type}
              at={event.happenedAt}
              time={moment(event.happenedAt)}
              recipient={event.recipient}
              detail={event.detail}
            />
          ))}
        </ol>
        {waiting && mail.nextAttemptAt ? (
          <p className="text-fg-muted text-sm">
            {mail.lastError
              ? `The last try failed: ${mail.lastError} Next try ${moment(mail.nextAttemptAt)}.`
              : `Goes out ${moment(mail.nextAttemptAt)}.`}
          </p>
        ) : null}
      </Section>

      <EmailBody html={mail.html} text={mail.text} />
    </Page>
  );
}
