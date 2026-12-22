import type { ComponentProps } from "react";
import type { Item, ListMode, Role } from "~/features/browser/types";
import { useRef, useState } from "react";
import { Button, buttonVariants } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Download, Pencil, Share2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumbs } from "~/features/browser/components/Breadcrumbs";
import { NameDialog } from "~/features/browser/components/NameDialog";
import { contentUrl } from "~/features/browser/content-url";
import { canEdit } from "~/features/browser/types";
import { useNodeActions } from "~/features/browser/use-node-actions";
import { formatBytes } from "~/features/nodes/file-types";
import { FilePreview } from "~/features/preview/components/FilePreview";
import { ShareDialog } from "~/features/shares/components/ShareDialog";
import { useTRPC } from "~/platform/trpc-client";
import { formatRelative } from "~/ui/format-relative";

async function uploadVersion(id: string, file: File, mode: ListMode) {
  const params = new URLSearchParams({ replace: id });
  if (mode.kind === "link") params.set("s", mode.token);
  const response = await fetch(`/api/upload?${params}`, {
    method: "PUT",
    headers: { "content-type": file.type || "application/octet-stream" },
    body: file,
  });
  if (!response.ok) {
    const result = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(result.message ?? "The upload failed. Try again.");
  }
}

export function FileView({
  item,
  role,
  root,
  crumbs,
  mode,
  now,
}: {
  item: Item;
  role: Role;
  root: ComponentProps<typeof Breadcrumbs>["root"] | null;
  crumbs: ComponentProps<typeof Breadcrumbs>["crumbs"];
  mode: ListMode;
  now: Date;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const actions = useNodeActions();
  const picker = useRef<HTMLInputElement>(null);
  const [dialog, setDialog] = useState<"rename" | "share" | null>(null);
  const [version, setVersion] = useState(0);
  const member = mode.kind === "member";
  const editable = canEdit(role);
  // An editor may change a file in a shared folder, not a file shared on its own.
  const canTrash =
    member && (role === "owner" || (editable && crumbs.length > 0));
  const parent = crumbs.at(-1);
  const src = `${contentUrl(item.id, mode)}${version ? `${mode.kind === "link" ? "&" : "?"}v=${version}` : ""}`;

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-8 sm:py-8">
      {root ? (
        <Breadcrumbs root={root} crumbs={crumbs} mode={mode} canDrop={false} />
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-display text-title truncate font-medium tracking-tight">
            {item.name}
          </h1>
          <p className="text-fg-muted text-sm">
            {formatBytes(item.size)} · changed{" "}
            {formatRelative(item.updatedAt, now)}
            {member && role !== "owner" ? ` · owned by ${item.ownerName}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {member && editable ? (
            <Button variant="ghost" onClick={() => setDialog("rename")}>
              <Pencil />
              Rename
            </Button>
          ) : null}
          {canTrash ? (
            <Button
              variant="ghost"
              onClick={() =>
                actions.trash.mutate(
                  { ids: [item.id] },
                  {
                    onSuccess: () =>
                      void (parent
                        ? navigate({
                            to: "/folder/$folderId",
                            params: { folderId: parent.id },
                          })
                        : navigate({ to: role === "owner" ? "/" : "/shared" })),
                  },
                )
              }
            >
              <Trash2 />
              Move to trash
            </Button>
          ) : null}
          {editable ? (
            <Button variant="secondary" onClick={() => picker.current?.click()}>
              <Upload />
              New version
            </Button>
          ) : null}
          {member && role === "owner" ? (
            <Button variant="secondary" onClick={() => setDialog("share")}>
              <Share2 />
              Share
            </Button>
          ) : null}
          <a
            href={contentUrl(item.id, mode, true)}
            className={buttonVariants({ variant: "primary" })}
          >
            <Download />
            Download
          </a>
        </div>
      </div>
      <FilePreview
        key={src}
        src={src}
        name={item.name}
        mime={item.mime}
        size={item.size}
      />
      <input
        ref={picker}
        type="file"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          toast.promise(
            uploadVersion(item.id, file, mode).then(async () => {
              await Promise.all([
                queryClient.invalidateQueries(trpc.nodes.pathFilter()),
                queryClient.invalidateQueries(trpc.shares.open.pathFilter()),
              ]);
              setVersion((value) => value + 1);
            }),
            {
              loading: "Uploading the new version…",
              success: "Saved the new version.",
              error: (error: Error) => error.message,
            },
          );
        }}
      />
      {dialog === "rename" ? (
        <NameDialog
          title="Rename file"
          label="Name"
          initial={item.name}
          submitLabel="Rename"
          onSubmit={(name) => actions.rename.mutateAsync({ id: item.id, name })}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "share" ? (
        <ShareDialog
          nodeId={item.id}
          name={item.name}
          kind="file"
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}
