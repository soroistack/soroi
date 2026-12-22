import { useSuspenseQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { FolderView } from "~/features/browser/components/FolderView";
import { useTRPC } from "~/platform/trpc-client";

export function FolderPage() {
  const { folderId } = useParams({ from: "/_app/folder/$folderId" });
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.nodes.folder.queryOptions({ folderId }),
  );
  return (
    <FolderView
      title={data.folder.name}
      root={
        data.role === "owner"
          ? { label: "My files", to: "/" }
          : { label: "Shared with me", to: "/shared" }
      }
      crumbs={data.crumbs}
      folderId={data.folder.id}
      role={data.role}
      items={data.items}
      now={data.now}
      mode={{ kind: "member" }}
      empty={
        <>
          <p className="font-medium">This folder is empty</p>
          <p className="text-fg-muted text-sm">
            {data.role === "view"
              ? "Nothing here yet."
              : "Drop files here, or use Upload."}
          </p>
        </>
      }
    />
  );
}
