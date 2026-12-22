import { KeyRound } from "lucide-react";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import { SDK_PRODUCT_NAMES } from "~/features/sdk-keys/sdk-keys";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { CopyButton } from "~/ui/CopyButton";

export function SdkKeyRow({
  sdkKey,
  onRevoke,
}: {
  sdkKey: {
    id: string;
    name: string;
    publicKey: string;
    secretHint: string;
    products: string[];
    lastUsedAt: Date | null;
  };
  onRevoke: ((id: string) => Promise<unknown>) | null;
}) {
  return (
    <li className="flex items-start gap-3 px-4 py-3.5 sm:gap-4 sm:px-5">
      <span className="bg-raised text-fg-muted rounded-control grid size-9 shrink-0 place-items-center">
        <KeyRound className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-fg text-sm font-medium">{sdkKey.name}</span>
          {sdkKey.products.map((product) => (
            <Badge key={product}>{SDK_PRODUCT_NAMES[product] ?? product}</Badge>
          ))}
        </div>
        <div className="flex min-w-0 items-center gap-1 text-xs">
          <span className="text-fg-muted truncate font-mono">
            {sdkKey.publicKey}
          </span>
          <CopyButton value={sdkKey.publicKey} label="public key" />
        </div>
        <span className="text-fg-subtle text-xs">
          Secret key <span className="font-mono">sk_…{sdkKey.secretHint}</span>
          {", "}
          {sdkKey.lastUsedAt ? (
            <>
              last used <TimeAgo at={sdkKey.lastUsedAt} />
            </>
          ) : (
            "not used yet"
          )}
        </span>
      </div>
      {onRevoke ? (
        <ConfirmDialog
          trigger={
            <Button variant="ghost" size="sm">
              Revoke
            </Button>
          }
          title={`Revoke ${sdkKey.name}?`}
          description="Apps that use this key stop sending errors, page views, issues and e-mail within a minute."
          confirmLabel="Revoke key"
          tone="danger"
          onConfirm={async () => {
            await onRevoke(sdkKey.id);
          }}
        />
      ) : null}
    </li>
  );
}
