import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      homeLabel="Back to the apps"
      className="min-h-dvh"
    />
  );
}
