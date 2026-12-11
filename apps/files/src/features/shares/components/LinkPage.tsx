import { useSuspenseQuery } from "@tanstack/react-query";
import { useParams, useSearch } from "@tanstack/react-router";
import { FolderView } from "~/features/browser/components/FolderView";
import { FileView } from "~/features/preview/components/FileView";
import { LinkFile } from "~/features/shares/components/LinkFile";
import { Logo } from "~/features/shell/components/Logo";
import { UploadTray } from "~/features/uploads/components/UploadTray";
import { useTRPC } from "~/platform/trpc-client";

// What a share link opens, without an account: one file, or a folder to browse.
export function LinkPage() {
  const { token } = useParams({ from: "/s/$token" });
  const search = useSearch({ from: "/s/$token" });
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.shares.open.queryOptions({ token, folderId: search.folder }),
  );
  const mode = { kind: "link" as const, token };
  const sharedRoot = { label: data.root.name, folderId: data.root.nodeId };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-3 px-4 py-3 sm:px-8">
        <Logo />
        <span className="font-display text-sm font-medium">Soroi Files</span>
        <span className="text-fg-subtle text-caption">Shared with a link</span>
      </header>
      <main className="flex min-h-0 flex-1 flex-col">
        {search.file && data.kind === "folder" ? (
          <LinkFile token={token} fileId={search.file} root={sharedRoot} />
        ) : data.kind === "file" ? (
          <FileView
            item={data.file.item}
            role={data.file.role}
            root={null}
            crumbs={[]}
            mode={mode}
            now={data.now}
          />
        ) : (
          <FolderView
            title={data.folder.folder.name}
            root={data.folder.crumbs.length > 0 ? sharedRoot : null}
            crumbs={data.folder.crumbs.slice(1)}
            folderId={data.folder.folder.id}
            role={data.folder.role}
            items={data.folder.items}
            now={data.now}
            mode={mode}
            empty={
              <p className="text-fg-muted text-sm">This folder is empty.</p>
            }
          />
        )}
      </main>
      <UploadTray />
    </div>
  );
}
