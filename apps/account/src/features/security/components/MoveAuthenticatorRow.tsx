import type { AuthenticatorKey } from "~/features/security/components/AuthenticatorSteps";
import { useState } from "react";
import { AuthenticatorSteps } from "~/features/security/components/AuthenticatorSteps";
import { CodeRow } from "~/features/security/components/CodeRow";
import {
  finishAuthenticatorMove,
  startAuthenticatorMove,
} from "~/features/security/functions";
import { Button } from "~/ui/Button";
import { SettingRow } from "~/ui/SettingRow";

export function MoveAuthenticatorRow({
  onMoved,
}: {
  onMoved: (recoveryCodes: string[]) => void;
}) {
  const [authenticator, setAuthenticator] = useState<AuthenticatorKey | null>(
    null,
  );

  if (authenticator) {
    return (
      <SettingRow
        label="New authenticator app"
        value="The old app keeps working until the new one shows a correct code."
        action={
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setAuthenticator(null)}
          >
            Cancel
          </Button>
        }
      >
        <AuthenticatorSteps
          authenticator={authenticator}
          submitLabel="Move"
          onSubmit={async (code) => {
            const result = await finishAuthenticatorMove({ data: { code } });
            if (result.ok) {
              setAuthenticator(null);
              onMoved(result.recoveryCodes);
            }
            return result;
          }}
        />
      </SettingRow>
    );
  }

  return (
    <CodeRow
      label="Move to another phone"
      value="Your other devices are signed out, and you get new recovery codes."
      buttonLabel="Move"
      hint="Enter the code that your authenticator app shows now, or one of your recovery codes."
      fieldLabel="Code from your app or a recovery code"
      placeholder="Code"
      onSubmit={async (code) => {
        const result = await startAuthenticatorMove({ data: { code } });
        if (result.ok) setAuthenticator(result);
        return result;
      }}
    />
  );
}
