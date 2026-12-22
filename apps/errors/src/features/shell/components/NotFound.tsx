import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      description="The link may be old, the page is in another workspace, or retention deleted it."
      homeLabel="Latest errors"
    />
  );
}
