import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      description="The document was deleted, it is not yours, or the signing link is wrong."
      homeLabel="Documents"
    />
  );
}
