import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      description="This page does not exist, or you are not in this group."
      homeLabel="Split"
    />
  );
}
