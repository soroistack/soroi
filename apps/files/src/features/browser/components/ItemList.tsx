import type { ReactNode } from "react";
import type { Item, ListMode, Role } from "~/features/browser/types";
import type { PickedFile } from "~/features/uploads/upload-queue";
import { useCallback, useState } from "react";
import { cn } from "@soroi/ui";
import { FileIcon } from "~/features/browser/components/FileIcon";
import { ItemLink } from "~/features/browser/components/ItemLink";
import { ItemMenu } from "~/features/browser/components/ItemMenu";
import { NameDialog } from "~/features/browser/components/NameDialog";
import { SelectionBar } from "~/features/browser/components/SelectionBar";
import { download } from "~/features/browser/download";
import { canEdit, NODE_DRAG_TYPE } from "~/features/browser/types";
import { useNodeActions } from "~/features/browser/use-node-actions";
import { formatBytes } from "~/features/nodes/file-types";
import { ShareDialog } from "~/features/shares/components/ShareDialog";
import { droppedFiles } from "~/features/uploads/upload-queue";
import { formatRelative } from "~/ui/format-relative";

type Dialog = { type: "rename" | "share"; item: Item } | null;

export function ItemList({
  items,
  now,
  mode,
  roleOf,
  sharedRoots = false,
  showOwner = false,
  detailOf,
  onDropFiles,
}: {
  items: Item[];
  now: Date;
  mode: ListMode;
  roleOf: (item: Item) => Role;
  // The items are shared roots: only their owner may move or delete them.
  sharedRoots?: boolean;
  showOwner?: boolean;
  detailOf?: (item: Item) => ReactNode;
  onDropFiles?: (files: PickedFile[], folderId: string) => void;
}) {
  const actions = useNodeActions();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [over, setOver] = useState<string | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const member = mode.kind === "member";
  // Ids of items that left the list (moved, trashed, another folder) drop out of the selection.
  const selected = items.filter((item) => picked.has(item.id));
  const clear = useCallback(() => setPicked(new Set()), []);
  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <ul className="flex flex-col">
        {items.map((item) => {
          const role = roleOf(item);
          const editable = member && canEdit(role);
          const changesItself = editable && (!sharedRoots || role === "owner");
          const isPicked = picked.has(item.id);
          return (
            <li
              key={item.id}
              draggable={changesItself}
              onDragStart={(event) => {
                event.dataTransfer.setData(NODE_DRAG_TYPE, item.id);
                event.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(event) => {
                if (item.kind !== "folder" || !canEdit(role)) return;
                const types = event.dataTransfer.types;
                if (
                  (member && types.includes(NODE_DRAG_TYPE)) ||
                  (onDropFiles && types.includes("Files"))
                ) {
                  event.preventDefault();
                  event.stopPropagation();
                  setOver(item.id);
                }
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(event) => {
                if (item.kind !== "folder") return;
                const moved = event.dataTransfer.getData(NODE_DRAG_TYPE);
                event.preventDefault();
                event.stopPropagation();
                setOver(null);
                if (moved) {
                  if (moved !== item.id)
                    actions.move.mutate({ ids: [moved], parentId: item.id });
                  return;
                }
                if (onDropFiles)
                  void droppedFiles(event.dataTransfer).then((files) =>
                    onDropFiles(files, item.id),
                  );
              }}
              className={cn(
                "group rounded-control hover:bg-raised/50 flex items-center gap-4 px-3 transition-colors",
                isPicked && "bg-accent/10 hover:bg-accent/10",
                over === item.id && "bg-accent/15 hover:bg-accent/15",
              )}
            >
              <input
                type="checkbox"
                checked={isPicked}
                onChange={() => toggle(item.id)}
                aria-label={`Select ${item.name}`}
                className={cn(
                  "accent-accent size-4 shrink-0 cursor-pointer transition-opacity",
                  selected.length === 0 &&
                    "pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100",
                )}
              />
              <ItemLink item={item} mode={mode}>
                <FileIcon kind={item.kind} mime={item.mime} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium">
                    {item.name}
                  </span>
                  {detailOf ? (
                    <span className="text-fg-subtle text-caption truncate">
                      {detailOf(item)}
                    </span>
                  ) : null}
                </span>
                {item.shared ? (
                  <span className="bg-accent/12 text-accent rounded-chip text-2xs shrink-0 px-1.5 py-0.5 font-medium">
                    Shared
                  </span>
                ) : null}
              </ItemLink>
              {showOwner ? (
                <span className="text-fg-muted text-caption hidden w-36 shrink-0 truncate md:block">
                  {item.ownerName}
                </span>
              ) : null}
              <span className="text-fg-subtle text-caption hidden w-24 shrink-0 tabular-nums sm:block">
                {formatRelative(item.updatedAt, now)}
              </span>
              <span className="text-fg-subtle text-caption w-16 shrink-0 text-right tabular-nums">
                {item.kind === "file" ? formatBytes(item.size) : ""}
              </span>
              <span className="flex w-8 shrink-0 justify-end">
                <ItemMenu
                  item={item}
                  mode={mode}
                  canRename={editable}
                  canTrash={changesItself}
                  canShare={member && role === "owner"}
                  onRename={() => setDialog({ type: "rename", item })}
                  onShare={() => setDialog({ type: "share", item })}
                  onTrash={() => actions.trash.mutate({ ids: [item.id] })}
                />
              </span>
            </li>
          );
        })}
      </ul>
      {selected.length > 0 ? (
        <SelectionBar
          count={selected.length}
          total={items.length}
          onSelectAll={() => setPicked(new Set(items.map((item) => item.id)))}
          onDownload={() => download(selected, mode)}
          onClear={clear}
        />
      ) : null}
      {dialog?.type === "rename" ? (
        <NameDialog
          title={`Rename ${dialog.item.kind}`}
          label="Name"
          initial={dialog.item.name}
          submitLabel="Rename"
          onSubmit={(name) =>
            actions.rename.mutateAsync({ id: dialog.item.id, name })
          }
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.type === "share" ? (
        <ShareDialog
          nodeId={dialog.item.id}
          name={dialog.item.name}
          kind={dialog.item.kind}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}
