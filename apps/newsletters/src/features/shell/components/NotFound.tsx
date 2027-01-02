import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      description="This page does not exist, or the link is from another workspace."
      homeLabel="Newsletters"
    />
  );
}
