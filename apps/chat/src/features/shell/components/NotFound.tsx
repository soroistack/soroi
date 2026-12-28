import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      description="This page does not exist, or you cannot open it. The link may be from another workspace or a chat you are not in."
      homeLabel="Chat"
    />
  );
}
