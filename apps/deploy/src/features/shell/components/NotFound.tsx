import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      description="Nothing answers at this address. It may have moved, or it never launched."
      homeLabel="Back to mission control"
    />
  );
}
