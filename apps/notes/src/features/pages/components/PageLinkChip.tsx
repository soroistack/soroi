import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { pageTitle } from "~/features/pages/page-cache";
import { useTRPC } from "~/platform/trpc-client";

// The title comes from the page list, so a renamed page shows its new title in every link.
// A guest of a shared page sees links to the owner's other pages as private.
export function PageLinkChip({ id }: { id: string }) {
  const trpc = useTRPC();
  const { pageId } = useParams({ strict: false });
  const list = useQuery(trpc.pages.list.queryOptions());
  const shared = useQuery(trpc.access.withMe.queryOptions());
  const current = useQuery({
    ...trpc.pages.get.queryOptions({ pageId: pageId ?? "" }),
    enabled: false,
  });
  const target =
    list.data?.pages.find((row) => row.id === id) ??
    shared.data?.find((row) => row.id === id);
  if (!target) {
    return (
      <span className="page-link" data-missing="">
        {current.data?.guest ? "Private page" : "Deleted page"}
      </span>
    );
  }
  return (
    <Link to="/p/$pageId" params={{ pageId: id }} className="page-link">
      {pageTitle(target.title)}
    </Link>
  );
}
