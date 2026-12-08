import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      description="This page does not exist, or it was not shared with you."
      homeLabel="Feed"
    />
  );
}
