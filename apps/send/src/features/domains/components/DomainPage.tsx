import { Button, ConfirmButton } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMoment } from "~/features/clock/use-moment";
import { DomainState } from "~/features/domains/components/DomainState";
import { RecordItem } from "~/features/domains/components/RecordItem";
import { useIsAdmin } from "~/features/session/use-is-admin";
import { useTRPC } from "~/platform/trpc-client";
import { Page } from "~/ui/Page";
import { Section } from "~/ui/Section";

const route = getRouteApi("/_app/domains/$domainId");

export function DomainPage() {
  const { domainId } = route.useParams();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const moment = useMoment();
  const isAdmin = useIsAdmin();
  const { data: domain } = useSuspenseQuery(
    trpc.domains.get.queryOptions({ id: domainId }),
  );
  const refresh = () =>
    queryClient.invalidateQueries(trpc.domains.pathFilter());
  const onError = (error: { message: string }) => toast.error(error.message);
  const check = useMutation(
    trpc.domains.check.mutationOptions({
      onSuccess: (checked) => {
        if (checked.confirmedAt) toast.success("The domain is confirmed.");
        else toast.info("Some required records are not found yet.");
      },
      onError,
      onSettled: refresh,
    }),
  );
  const test = useMutation(
    trpc.emails.sendTest.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries(trpc.emails.pathFilter());
        await navigate({ to: "/emails/$emailId", params: { emailId: id } });
      },
      onError,
    }),
  );
  const remove = useMutation(
    trpc.domains.remove.mutationOptions({
      onSuccess: async () => {
        await navigate({ to: "/domains" });
        await queryClient.invalidateQueries(trpc.domains.list.pathFilter());
      },
      onError,
    }),
  );
  const confirmed = Boolean(domain.confirmedAt);
  const required = domain.records.filter((record) => record.required);
  const optional = domain.records.filter((record) => !record.required);

  return (
    <Page
      title={<span className="wrap-anywhere">{domain.name}</span>}
      description={
        domain.checkedAt ? `Checked ${moment(domain.checkedAt)}` : undefined
      }
      actions={
        <>
          <DomainState confirmed={confirmed} />
          {isAdmin ? (
            <>
              {confirmed ? (
                <Button
                  size="sm"
                  variant="primary"
                  loading={test.isPending}
                  onClick={() => test.mutate({ domainId })}
                >
                  Send me a test
                </Button>
              ) : null}
              <Button
                size="sm"
                variant={confirmed ? "secondary" : "primary"}
                loading={check.isPending}
                onClick={() => check.mutate({ id: domainId })}
              >
                Check DNS now
              </Button>
              <ConfirmButton
                size="sm"
                variant="ghost"
                confirmLabel="Stop sending from it"
                loading={remove.isPending}
                onConfirm={() => remove.mutate({ id: domainId })}
              >
                Remove
              </ConfirmButton>
            </>
          ) : null}
        </>
      }
    >
      <Section
        title="Required records"
        text="Set these where the DNS of the domain is hosted. Send checks them every 10 minutes. New records can take up to a day to show."
      >
        <ul className="flex flex-col gap-5">
          {required.map((record) => (
            <RecordItem key={record.name} record={record} />
          ))}
        </ul>
      </Section>
      <Section
        title="Recommended records"
        text="They help e-mails stay out of spam. If the domain has a _dmarc record already, keep yours."
      >
        <ul className="flex flex-col gap-5">
          {optional.map((record) => (
            <RecordItem key={record.purpose} record={record} />
          ))}
        </ul>
      </Section>
    </Page>
  );
}
