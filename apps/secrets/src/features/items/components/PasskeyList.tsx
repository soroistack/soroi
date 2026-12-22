import type { Passkey } from "@soroi/secrets-crypto";
import { KeyRound, Trash2 } from "lucide-react";

export function PasskeyList({
  passkeys,
  canDelete,
  onDelete,
}: {
  passkeys: Passkey[];
  canDelete: boolean;
  onDelete: (passkey: Passkey) => void;
}) {
  return (
    <ul className="ml-11 flex flex-col gap-1">
      {passkeys.map((passkey) => (
        <li
          key={passkey.credentialId}
          className="bg-raised rounded-control flex items-center gap-3 py-1.5 pr-1.5 pl-3 text-sm"
        >
          <KeyRound className="text-fg-subtle size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">
            Passkey for{" "}
            <span className="font-medium">
              {passkey.userDisplayName || passkey.userName}
            </span>
            <span className="text-fg-muted"> · {passkey.rpId}</span>
          </span>
          {canDelete ? (
            <button
              type="button"
              className="rounded-chip text-fg-subtle hover:bg-surface hover:text-fg grid size-7 shrink-0 cursor-pointer place-items-center transition-colors"
              aria-label="Delete passkey"
              onClick={() => onDelete(passkey)}
            >
              <Trash2 className="size-4" />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
