import { KeyRound } from "lucide-react";
import { Badge } from "~/ui/Badge";
import { ConfirmButton } from "~/ui/ConfirmButton";
import { CopyButton } from "~/ui/CopyButton";
import { formatRelative } from "~/ui/format-relative";

const PRODUCT_NAMES: Record<string, string> = {
  errors: "Errors",
  analytics: "Analytics",
  issues: "Issues",
  email: "Email",
};

export function KeyRow({
  projectKey,
  now,
  onRevoke,
}: {
  projectKey: {
    id: string;
    name: string;
    publicKey: string;
    secretHint: string;
    products: string[];
    lastUsedAt: Date | null;
  };
  now: Date;
  onRevoke: ((id: string) => void) | null;
}) {
  return (
    <li className="flex items-start gap-3 px-4 py-3.5 sm:gap-4 sm:px-5">
      <span className="bg-raised text-fg-muted rounded-control grid size-9 shrink-0 place-items-center">
        <KeyRound className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium">{projectKey.name}</span>
          {projectKey.products.map((product) => (
            <Badge key={product}>{PRODUCT_NAMES[product] ?? product}</Badge>
          ))}
        </div>
        <div className="text-caption flex min-w-0 items-center gap-1">
          <span className="text-fg-muted truncate font-mono">
            {projectKey.publicKey}
          </span>
          <CopyButton value={projectKey.publicKey} label="public key" />
        </div>
        <span className="text-fg-subtle text-caption">
          Secret key{" "}
          <span className="font-mono">sk_…{projectKey.secretHint}</span>
          {", "}
          {projectKey.lastUsedAt
            ? `last used ${formatRelative(projectKey.lastUsedAt, now)}`
            : "not used yet"}
        </span>
      </div>
      {onRevoke ? (
        <ConfirmButton
          size="sm"
          variant="ghost"
          confirmLabel="Revoke now"
          onConfirm={() => onRevoke(projectKey.id)}
        >
          Revoke
        </ConfirmButton>
      ) : null}
    </li>
  );
}
