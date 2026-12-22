import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      description="The PDF was deleted, or it belongs to another workspace."
      homeLabel="All PDFs"
    />
  );
}
