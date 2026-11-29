import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { transferOwnership } from "~/features/workspace/functions";
import { authMessage } from "~/ui/auth-message";
import { cn } from "~/ui/class-names";
import { ConfirmButton } from "~/ui/ConfirmButton";
import { FormError } from "~/ui/FormError";
import { inputClasses } from "~/ui/input-classes";
import { personName } from "~/ui/person-name";
import { SettingRow } from "~/ui/SettingRow";

export function TransferOwnershipRow({
  candidates,
}: {
  candidates: { id: string; name: string | null; email: string }[];
}) {
  const router = useRouter();
  const [userId, setUserId] = useState(candidates[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const picked = candidates.find((candidate) => candidate.id === userId);
  return (
    <SettingRow
      label="Transfer ownership"
      value={
        candidates.length > 0
          ? "The new owner can delete the workspace. You stay on as an admin."
          : "Invite someone first. Only a member of the workspace can become its owner."
      }
    >
      {candidates.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="New owner"
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
              className={cn(inputClasses, "h-8 max-w-64 flex-1")}
            >
              {candidates.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {personName(candidate)}
                </option>
              ))}
            </select>
            <ConfirmButton
              size="sm"
              confirmLabel={`Make ${personName(picked ?? null)} the owner`}
              onConfirm={async () => {
                const result = await transferOwnership({ data: { userId } });
                if (!result.ok) return setError(authMessage(result.error));
                setError(null);
                toast.success(`${personName(picked ?? null)} is the owner now`);
                await router.invalidate();
              }}
            >
              Transfer
            </ConfirmButton>
          </div>
          <FormError message={error} />
        </div>
      ) : null}
    </SettingRow>
  );
}
