import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      description="The page was deleted, or the link is from another workspace."
      homeLabel="All pages"
    />
  );
}
