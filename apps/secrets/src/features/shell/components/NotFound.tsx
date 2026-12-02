import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      description="The link may be old, or your access to this project was revoked."
      homeLabel="All projects"
    />
  );
}
