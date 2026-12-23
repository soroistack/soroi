import type { ItemData, Passkey } from "@soroi/secrets-crypto";
import type { DecryptedItem } from "~/features/items/items-client";
import { useState } from "react";
import { otpField, passkeysOf } from "@soroi/secrets-crypto";
import {
  Copy,
  Eye,
  EyeOff,
  History,
  Pencil,
  RotateCcw,
  Share2,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { KindIcon } from "~/features/items/components/KindIcon";
import { PasskeyList } from "~/features/items/components/PasskeyList";
import { primaryValue } from "~/features/items/item-kinds";
import { OtpCode } from "~/features/otp/components/OtpCode";
import { trpcClient } from "~/platform/trpc-client";
import { copySecret } from "~/ui/copy-secret";

// The rotation list puts items a person opened first, so their leave shows what to change.
function reportOpened(itemId: string, how: "reveal" | "copy") {
  trpcClient.e2e.items.opened.mutate({ itemId, how }).catch(() => undefined);
}

const ICON_BUTTON =
  "rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-8 shrink-0 cursor-pointer place-items-center transition-colors";

export function ItemRow({
  item,
  canEdit,
  onEdit,
  onTrash,
  onRestore,
  onHistory,
  onShare,
  onDeletePasskey,
}: {
  item: DecryptedItem;
  canEdit: boolean;
  onEdit: (data: ItemData) => void;
  onTrash: (data: ItemData) => void;
  onRestore: (data: ItemData) => void;
  onHistory: () => void;
  onShare: (data: ItemData) => void;
  onDeletePasskey: (data: ItemData, passkey: Passkey) => void;
}) {
  const [shown, setShown] = useState(false);
  const { data, row } = item;

  if (!data) {
    return (
      <li className="text-fg-muted flex items-center gap-3 py-2.5 text-sm">
        <TriangleAlert className="text-danger size-4" />
        An item that does not open on this device. Sync again, or ask a member
        for the newest vault key.
      </li>
    );
  }

  const value = primaryValue(data);
  const subtitle = [data.username, data.urls[0]?.replace(/^https?:\/\//, "")]
    .filter(Boolean)
    .join(" · ");
  const trashed = row.deletedAt !== null;
  const otp = otpField(data)?.value;
  const passkeys = passkeysOf(data);

  return (
    <li id={`item-${row.id}`} className="flex flex-col gap-2 py-2.5">
      <div className="flex flex-wrap items-center justify-end gap-x-1 gap-y-1 sm:flex-nowrap sm:gap-x-3">
        <KindIcon kind={data.kind} />
        <div className="ml-2 flex min-w-3/4 flex-1 flex-col sm:ml-0 sm:min-w-0">
          <span className="truncate font-medium">{data.name}</span>
          <span className="text-fg-muted text-caption truncate">
            {subtitle || " "}
            {row.source.startsWith("agent:") ? " · saved by an AI agent" : ""}
          </span>
        </div>
        {otp && !trashed ? (
          <OtpCode value={otp} onCopy={() => reportOpened(row.id, "copy")} />
        ) : null}
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label="Copy"
          onClick={() => {
            reportOpened(row.id, "copy");
            void copySecret(value).then(() =>
              toast.success("Copied. The clipboard clears in 30 s."),
            );
          }}
        >
          <Copy className="size-4" />
        </button>
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label={shown ? "Hide" : "Show"}
          onClick={() => {
            if (!shown) reportOpened(row.id, "reveal");
            setShown(!shown);
          }}
        >
          {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label="History"
          onClick={onHistory}
        >
          <History className="size-4" />
        </button>
        {!trashed ? (
          <button
            type="button"
            className={ICON_BUTTON}
            aria-label="Share a link"
            onClick={() => onShare(data)}
          >
            <Share2 className="size-4" />
          </button>
        ) : null}
        {canEdit && !trashed ? (
          <>
            <button
              type="button"
              className={ICON_BUTTON}
              aria-label="Edit"
              onClick={() => onEdit(data)}
            >
              <Pencil className="size-4" />
            </button>
            <button
              type="button"
              className={ICON_BUTTON}
              aria-label="Move to trash"
              onClick={() => onTrash(data)}
            >
              <Trash2 className="size-4" />
            </button>
          </>
        ) : null}
        {canEdit && trashed ? (
          <button
            type="button"
            className={ICON_BUTTON}
            aria-label="Restore"
            onClick={() => onRestore(data)}
          >
            <RotateCcw className="size-4" />
          </button>
        ) : null}
      </div>
      {passkeys.length > 0 ? (
        <PasskeyList
          passkeys={passkeys}
          canDelete={canEdit && !trashed}
          onDelete={(passkey) => onDeletePasskey(data, passkey)}
        />
      ) : null}
      {shown ? (
        <pre className="bg-raised rounded-control ml-11 overflow-x-auto px-3 py-2 font-mono text-sm break-all whitespace-pre-wrap">
          {value}
          {data.notes ? `\n\n${data.notes}` : ""}
        </pre>
      ) : null}
    </li>
  );
}
