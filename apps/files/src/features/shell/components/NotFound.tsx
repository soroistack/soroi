import { NotFoundPage } from "@soroi/ui";

export function NotFound({ data }: { data?: unknown }) {
  return (
    <NotFoundPage
      data={data}
      description="The file was deleted or moved to the trash, it is not shared with you, or the link was turned off."
      homeLabel="My files"
    />
  );
}
