import type { AccountKeys } from "@soroi/secrets-crypto";
import type { RecoveryKit as Kit } from "~/features/keys/account-client";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { createAccount } from "~/features/keys/account-client";
import { MasterPasswordField } from "~/features/keys/components/MasterPasswordField";
import { RecoveryKit } from "~/features/keys/components/RecoveryKit";
import { TrustDeviceField } from "~/features/keys/components/TrustDeviceField";
import { rememberSecretKey } from "~/features/keys/device-secret-key";
import { setUnlocked } from "~/features/keys/keys-store";

export function SetupForm({
  accountId,
  email,
}: {
  accountId: string;
  email: string;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState<{ kit: Kit; keys: AccountKeys } | null>(
    null,
  );

  if (done) {
    return (
      <RecoveryKit
        kit={done.kit}
        email={email}
        onDone={async () => {
          setUnlocked({ accountId, keys: done.keys });
          await queryClient.invalidateQueries();
        }}
      />
    );
  }

  async function submit(form: FormData) {
    const password = String(form.get("password"));
    if (password !== String(form.get("repeat"))) {
      setError("The two passwords do not match.");
      return;
    }
    setError(null);
    setProgress(0);
    try {
      const result = await createAccount({
        accountId,
        masterPassword: password,
        onProgress: setProgress,
      });
      if (form.get("trust"))
        rememberSecretKey(accountId, result.kit.secretKeyText);
      setDone(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Setup failed.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(new FormData(event.currentTarget));
      }}
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-lg font-medium tracking-tight">
          Make your vault
        </h2>
        <p className="text-fg-muted text-sm">
          Your secrets are encrypted on your devices with this master password.
          Soroi never sees it and cannot reset it. Use a long sentence you will
          remember.
        </p>
      </div>
      <MasterPasswordField name="password" autoFocus newPassword />
      <MasterPasswordField label="Repeat it" name="repeat" newPassword />
      <TrustDeviceField defaultChecked />
      {error ? <p className="text-danger text-sm">{error}</p> : null}
      <Button type="submit" variant="primary" loading={progress !== null}>
        {progress === null
          ? "Make my vault"
          : `Making keys ${Math.round(progress * 100)}%`}
      </Button>
    </form>
  );
}
