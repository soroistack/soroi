import { useSuspenseQuery } from "@tanstack/react-query";
import { NewsletterRow } from "~/features/newsletters/components/NewsletterRow";
import { accountUrl } from "~/platform/account-links";
import { useTRPC } from "~/platform/trpc-client";
import { linkClasses } from "~/ui/link-classes";
import { Page } from "~/ui/Page";

export function NewslettersPage() {
  const trpc = useTRPC();
  const { data: newsletters } = useSuspenseQuery({
    ...trpc.newsletters.list.queryOptions(),
    refetchInterval: 5_000,
  });
  return (
    <Page
      title="Newsletters"
      description={
        <>
          Ask{" "}
          <a href={accountUrl("/agents")} className={linkClasses}>
            your agent
          </a>{" "}
          for a newsletter. It shows up here for you to read and send.
        </>
      }
    >
      <ul className="-mx-3 flex flex-col">
        {newsletters.map((item) => (
          <NewsletterRow key={item.id} item={item} />
        ))}
      </ul>
    </Page>
  );
}
