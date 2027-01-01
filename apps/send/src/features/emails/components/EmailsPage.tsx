import type { EmailStatus } from "~/features/emails/email-status";
import { useEffect, useState } from "react";
import { Button, cn, inputClasses, ListFilter } from "@soroi/ui";
import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { EmailRow } from "~/features/emails/components/EmailRow";
import { FirstSteps } from "~/features/emails/components/FirstSteps";
import { emailListOptions } from "~/features/emails/email-list";
import { EMAIL_STATUSES, STATUS_LABELS } from "~/features/emails/email-status";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyNote } from "~/ui/EmptyNote";
import { Page } from "~/ui/Page";

const route = getRouteApi("/_app/emails/");

export function EmailsPage() {
  const trpc = useTRPC();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const [text, setText] = useState(search.q ?? "");
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useSuspenseInfiniteQuery({
      ...emailListOptions(trpc, search),
      refetchInterval: 5_000,
    });
  const emails = data.pages.flatMap((page) => page.emails);
  const filtered = Boolean(search.status || search.q);

  useEffect(() => {
    if (text === (search.q ?? "")) return;
    const timer = setTimeout(
      () =>
        void navigate({
          search: (prev) => ({ ...prev, q: text || undefined }),
          replace: true,
        }),
      250,
    );
    return () => clearTimeout(timer);
  }, [text, search.q, navigate]);

  if (!emails.length && !filtered) return <FirstSteps />;

  return (
    <Page
      title="E-mails"
      actions={
        <>
          <select
            aria-label="Status"
            value={search.status ?? ""}
            onChange={(event) =>
              void navigate({
                search: (prev) => ({
                  ...prev,
                  status: (event.target.value || undefined) as
                    | EmailStatus
                    | undefined,
                }),
              })
            }
            className={cn(inputClasses, "h-9 w-auto")}
          >
            <option value="">Every status</option>
            {EMAIL_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
          <ListFilter
            value={text}
            onChange={setText}
            placeholder="Address or subject"
          />
        </>
      }
    >
      {emails.length ? (
        <ul className="-mx-3 flex flex-col">
          {emails.map((item) => (
            <EmailRow key={item.id} item={item} />
          ))}
        </ul>
      ) : (
        <EmptyNote>No e-mail matches.</EmptyNote>
      )}
      {hasNextPage ? (
        <Button
          className="self-center"
          loading={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          Show older
        </Button>
      ) : null}
    </Page>
  );
}
