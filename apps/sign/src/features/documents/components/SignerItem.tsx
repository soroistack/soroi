import type { ReactNode } from "react";
import type { Signer } from "~/features/documents/format";
import { CircleCheck, Clock } from "lucide-react";
import { formatDateTime, methodText } from "~/features/documents/format";

// One person on a document: who they are and whether they have signed. `actions` is for the owner.
export function SignerItem({
  signer,
  you = false,
  actions,
}: {
  signer: Signer;
  you?: boolean;
  actions?: ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 py-2.5">
      {signer.signedAt ? (
        <CircleCheck className="text-add mt-0.5 size-5 shrink-0" />
      ) : (
        <Clock className="text-fg-subtle mt-0.5 size-5 shrink-0" />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">
          {signer.signedName ?? signer.name}
          {you ? (
            <span className="text-fg-subtle font-normal"> (you)</span>
          ) : null}
        </span>
        <span className="text-fg-muted text-caption truncate">
          {signer.email}
        </span>
        <span className="text-fg-subtle text-caption">
          {signer.signedAt
            ? `${methodText(signer)}, ${formatDateTime(signer.signedAt)}`
            : signer.invitedAt
              ? `Invited ${formatDateTime(signer.invitedAt)}`
              : "Not invited by e-mail"}
        </span>
      </div>
      {actions ? <div className="flex shrink-0 gap-1">{actions}</div> : null}
    </li>
  );
}
