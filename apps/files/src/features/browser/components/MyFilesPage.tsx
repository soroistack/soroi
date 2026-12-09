import { useSuspenseQuery } from "@tanstack/react-query";
import { FolderView } from "~/features/browser/components/FolderView";
import { StorageMeter } from "~/features/browser/components/StorageMeter";
import { useTRPC } from "~/platform/trpc-client";

export function MyFilesPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.nodes.myFiles.queryOptions());
  return (
    <FolderView
      title="My files"
      root={null}
      crumbs={[]}
      folderId={null}
      role="owner"
      items={data.items}
      now={data.now}
      mode={{ kind: "member" }}
      aside={<StorageMeter />}
      empty={
        <>
          <p className="font-medium">Your files go here</p>
          <p className="text-fg-muted text-sm">
            Drop files or whole folders on this page, or use Upload. They stay
            private until you share them with a link or with people in this
            workspace.
          </p>
        </>
      }
    />
  );
}
