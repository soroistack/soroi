import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { pageTitle } from "~/features/pages/page-cache";
import { useTRPC } from "~/platform/trpc-client";

// The title comes from the page list, so a renamed page shows its new title in every link.
export function PageLinkChip({ id }: { id: string }) {
  const trpc = useTRPC();
  const list = useQuery(trpc.pages.list.queryOptions());
  const target = list.data?.pages.find((row) => row.id === id);
  if (!target) {
    return (
      <span className="page-link" data-missing="">
        Deleted page
      </span>
    );
  }
  return (
    <Link to="/p/$pageId" params={{ pageId: id }} className="page-link">
      {pageTitle(target.title)}
    </Link>
  );
}
