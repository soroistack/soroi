import { useState } from "react";
import { Button, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { NewPageDialog } from "~/features/pages/components/NewPageDialog";
import { publicPageUrl } from "~/features/pages/public-url";
import { useTRPC } from "~/platform/trpc-client";

export function PagesPage() {
  const trpc = useTRPC();
  const { data: pages } = useSuspenseQuery(trpc.pages.list.queryOptions());
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader
        title="Status pages"
        description="Public pages for your users. Each one shows the monitors you pick, in your order and with your names."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus />
            New page
          </Button>
        }
      />
      {pages.length === 0 ? (
        <div className="rounded-panel bg-surface/70 flex flex-col gap-2 px-6 py-8">
          <p className="font-medium">No status pages yet</p>
          <p className="text-fg-muted max-w-xl">
            Make a page, pick its monitors and publish it. Then link to it from
            your site or embed its badge.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {pages.map((item) => (
            <li key={item.id}>
              <Link
                to="/pages/$pageId"
                params={{ pageId: item.id }}
                className="rounded-panel bg-surface/70 hover:bg-surface grid gap-x-6 gap-y-1 px-5 py-4 transition-colors sm:grid-cols-[minmax(0,1fr)_auto]"
              >
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="truncate font-medium">{item.title}</span>
                  <span className="text-fg-subtle text-caption truncate font-mono">
                    {publicPageUrl(item.slug)}
                  </span>
                </span>
                <span className="text-caption flex items-center gap-3 sm:justify-end">
                  <span className="text-fg-muted">
                    {item.monitors} monitor{item.monitors === 1 ? "" : "s"}
                  </span>
                  <span
                    className={
                      item.published
                        ? "text-state-ok font-medium"
                        : "text-fg-subtle"
                    }
                  >
                    {item.published ? "Published" : "Draft"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {creating ? <NewPageDialog onClose={() => setCreating(false)} /> : null}
    </>
  );
}
