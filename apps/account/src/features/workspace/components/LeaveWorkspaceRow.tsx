import { useState } from "react";
import { leaveWorkspace } from "~/features/workspace/functions";
import { authMessage } from "~/ui/auth-message";
import { ConfirmButton } from "~/ui/ConfirmButton";
import { FormError } from "~/ui/FormError";
import { SettingRow } from "~/ui/SettingRow";

export function LeaveWorkspaceRow({ name }: { name: string }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <SettingRow
      label={`Leave ${name}`}
      value="You lose access in every Soroi app. An admin can invite you back."
      action={
        <ConfirmButton
          size="sm"
          variant="danger"
          confirmLabel="Leave now"
          onConfirm={async () => {
            const result = await leaveWorkspace();
            if (!result.ok) return setError(authMessage(result.error));
            window.location.assign(result.next);
          }}
        >
          Leave workspace
        </ConfirmButton>
      }
    >
      <FormError message={error} />
    </SettingRow>
  );
}
