import type { ComponentProps, ReactNode } from "react";
import type { Item, ListMode, Role } from "~/features/browser/types";
import type { PickedFile } from "~/features/uploads/upload-queue";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumbs } from "~/features/browser/components/Breadcrumbs";
import { FolderToolbar } from "~/features/browser/components/FolderToolbar";
import { ItemList } from "~/features/browser/components/ItemList";
import { NameDialog } from "~/features/browser/components/NameDialog";
import { download } from "~/features/browser/download";
import { canEdit } from "~/features/browser/types";
import { useNodeActions } from "~/features/browser/use-node-actions";
import { DropZone } from "~/features/uploads/components/DropZone";
import { useUploader } from "~/features/uploads/components/use-uploader";
import { useTRPC } from "~/platform/trpc-client";

// One folder: the way up, the toolbar, the items, and uploads by button or drop.
export function FolderView({
  title,
  root,
  crumbs,
  folderId,
  role,
  items,
  now,
  mode,
  aside,
  empty,
}: {
  title: string;
  root: ComponentProps<typeof Breadcrumbs>["root"] | null;
  crumbs: ComponentProps<typeof Breadcrumbs>["crumbs"];
  folderId: string | null;
  role: Role;
  items: Item[];
  now: Date;
  mode: ListMode;
  aside?: ReactNode;
  empty: ReactNode;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const actions = useNodeActions();
  const [naming, setNaming] = useState(false);
  const token = mode.kind === "link" ? mode.token : undefined;
  const startUpload = useUploader(token);
  const upload = (files: PickedFile[]) => startUpload(files, folderId);
  const linkFolder = useMutation(
    trpc.shares.createFolder.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(trpc.shares.open.pathFilter()),
      onError: (error) => toast.error(error.message),
    }),
  );
  const editable = canEdit(role);

  return (
    <DropZone
      enabled={editable}
      label={`Drop to upload into ${title}`}
      onFiles={upload}
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-8 sm:py-8">
        {root ? (
          <Breadcrumbs
            root={root}
            crumbs={crumbs}
            mode={mode}
            canDrop={editable}
          />
        ) : null}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="font-display text-title truncate font-medium tracking-tight">
              {title}
            </h1>
            {!editable ? (
              <p className="text-fg-muted text-sm">You can view this folder.</p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {folderId && items.length > 0 ? (
              <Button
                variant="ghost"
                onClick={() =>
                  download([{ id: folderId, kind: "folder" }], mode)
                }
              >
                <Download />
                Download
              </Button>
            ) : null}
            {editable ? (
              <FolderToolbar
                onNewFolder={() => setNaming(true)}
                onFiles={upload}
              />
            ) : null}
          </div>
        </div>
        {aside}
        {items.length === 0 ? (
          <div className="bg-surface/60 rounded-panel flex flex-col items-start gap-1 px-6 py-8">
            {empty}
          </div>
        ) : (
          <ItemList
            key={folderId ?? "root"}
            items={items}
            now={now}
            mode={mode}
            roleOf={() => role}
            onDropFiles={
              editable
                ? (files, target) => startUpload(files, target)
                : undefined
            }
          />
        )}
      </div>
      {naming ? (
        <NameDialog
          title="New folder"
          label="Folder name"
          initial="New folder"
          submitLabel="Create"
          onSubmit={(name) =>
            token && folderId
              ? linkFolder.mutateAsync({ token, parentId: folderId, name })
              : actions.createFolder.mutateAsync({ parentId: folderId, name })
          }
          onClose={() => setNaming(false)}
        />
      ) : null}
    </DropZone>
  );
}
