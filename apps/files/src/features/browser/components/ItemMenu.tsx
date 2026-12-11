import type { Item, ListMode } from "~/features/browser/types";
import {
  Download,
  MoreHorizontal,
  Pencil,
  PenLine,
  Share2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { download } from "~/features/browser/download";
import { sendToSign } from "~/features/browser/send-to-sign";
import { MenuItem } from "~/ui/MenuItem";
import { Popover } from "~/ui/Popover";

export function ItemMenu({
  item,
  mode,
  canRename,
  canTrash,
  canShare,
  onRename,
  onShare,
  onTrash,
}: {
  item: Item;
  mode: ListMode;
  canRename: boolean;
  canTrash: boolean;
  canShare: boolean;
  onRename: () => void;
  onShare: () => void;
  onTrash: () => void;
}) {
  return (
    <Popover
      label={`Actions for ${item.name}`}
      align="end"
      trigger={<MoreHorizontal />}
      triggerClassName="opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
    >
      {(close) => (
        <>
          <MenuItem
            onClick={() => {
              close();
              download([item], mode);
            }}
          >
            <Download />
            {item.kind === "folder" ? "Download as zip" : "Download"}
          </MenuItem>
          {item.kind === "file" && mode.kind === "member" ? (
            <MenuItem
              onClick={() => {
                close();
                sendToSign(item).catch((error: unknown) =>
                  toast.error(
                    error instanceof Error
                      ? error.message
                      : "Soroi Sign did not take the file.",
                  ),
                );
              }}
            >
              <PenLine />
              Send to Sign
            </MenuItem>
          ) : null}
          {canShare ? (
            <MenuItem
              onClick={() => {
                close();
                onShare();
              }}
            >
              <Share2 />
              Share
            </MenuItem>
          ) : null}
          {canRename ? (
            <MenuItem
              onClick={() => {
                close();
                onRename();
              }}
            >
              <Pencil />
              Rename
            </MenuItem>
          ) : null}
          {canTrash ? (
            <MenuItem
              danger
              onClick={() => {
                close();
                onTrash();
              }}
            >
              <Trash2 />
              Move to trash
            </MenuItem>
          ) : null}
        </>
      )}
    </Popover>
  );
}
