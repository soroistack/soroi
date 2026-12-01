import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      description="The link may be old, or the issue was deleted by retention."
      homeLabel="All projects"
    />
  );
}
