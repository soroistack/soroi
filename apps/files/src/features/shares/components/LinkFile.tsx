import { useSuspenseQuery } from "@tanstack/react-query";
import { FileView } from "~/features/preview/components/FileView";
import { useTRPC } from "~/platform/trpc-client";

// A file inside a folder that a link shares.
export function LinkFile({
  token,
  fileId,
  root,
}: {
  token: string;
  fileId: string;
  root: { label: string; folderId: string };
}) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.shares.file.queryOptions({ token, id: fileId }),
  );
  return (
    <FileView
      item={data.item}
      role={data.role}
      root={root}
      crumbs={data.crumbs.slice(1)}
      mode={{ kind: "link", token }}
      now={data.now}
    />
  );
}
