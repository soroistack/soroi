import { buttonVariants } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { NetworkMark } from "~/features/pages/components/NetworkMark";
import { PagePostRow } from "~/features/pages/components/PagePostRow";
import { networkName } from "~/features/platforms/platform";
import { useTRPC } from "~/platform/trpc-client";

// The Facebook pages and Instagram profiles of the Meta accounts, with posts to boost.
export function PagesSection() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.pages.list.queryOptions());
  if (data.pages.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">Pages</h2>
        <p className="text-fg-muted text-sm">
          Boost a post to show it to more people for a few days.
        </p>
      </div>
      {data.pages.map((page) => (
        <div key={page.id} className="rounded-panel bg-surface">
          <div className="flex items-center gap-3 px-5 py-3">
            <NetworkMark network={page.network} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">{page.name}</span>
              <span className="text-fg-subtle text-caption">
                {networkName[page.network]} · @{page.handle}
              </span>
            </div>
            <a
              href={`https://www.${page.network}.com/${page.handle}`}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ size: "sm", variant: "ghost" })}
            >
              Open
              <ArrowUpRight />
            </a>
          </div>
          <ul className="divide-line border-line divide-y border-t">
            {page.posts.map((post) => (
              <PagePostRow
                key={post.id}
                page={page}
                post={post}
                currency={data.currency}
                resultName={data.resultName}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
