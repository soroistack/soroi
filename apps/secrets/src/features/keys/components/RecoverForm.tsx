import type { AccountKeys } from "@soroi/secrets-crypto";
import type {
  RecoveryKit as Kit,
  StoredAccount,
} from "~/features/keys/account-client";
import { useState } from "react";
import { Button, TextField } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { TRPCClientError } from "@trpc/client";
import { recoverAccount } from "~/features/keys/account-client";
import { MasterPasswordField } from "~/features/keys/components/MasterPasswordField";
import { RecoveryKit } from "~/features/keys/components/RecoveryKit";
import { forgetSecretKey } from "~/features/keys/device-secret-key";
import { setUnlocked } from "~/features/keys/keys-store";
import { accountUrl } from "~/platform/account-links";

export function RecoverForm({
  account,
  email,
  onCancel,
}: {
  account: StoredAccount;
  email: string;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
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
          setUnlocked({ accountId: account.accountId, keys: done.keys });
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
    setNeedsSignIn(false);
    setProgress(0);
    try {
      const result = await recoverAccount({
        account,
        recoveryCodeText: String(form.get("recoveryCode")),
        newMasterPassword: password,
        onProgress: setProgress,
      });
      forgetSecretKey(account.accountId);
      setDone(result);
    } catch (cause) {
      if (
        cause instanceof TRPCClientError &&
        cause.data?.code === "UNAUTHORIZED"
      ) {
        setNeedsSignIn(true);
        return;
      }
      setError(cause instanceof Error ? cause.message : "Recovery failed.");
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
          Set a new master password
        </h2>
        <p className="text-fg-muted text-sm">
          Enter the recovery code from your kit. You get a new secret key, so
          other devices need the new kit once.
        </p>
      </div>
      <TextField
        label="Recovery code"
        name="recoveryCode"
        required
        autoFocus
        placeholder="R1-XXXXXX-XXXXXX-XXXXXX-XXXXXX-XX"
        autoComplete="off"
        spellCheck={false}
        className="font-mono"
      />
      <MasterPasswordField
        label="New master password"
        name="password"
        newPassword
      />
      <MasterPasswordField label="Repeat it" name="repeat" newPassword />
      {error ? <p className="text-danger text-sm">{error}</p> : null}
      {needsSignIn ? (
        <p className="text-danger text-sm">
          <a
            href={accountUrl(
              `/reauth?next=${encodeURIComponent(window.location.href)}`,
            )}
            target="_blank"
            rel="noreferrer"
            className="text-fg underline underline-offset-2"
          >
            Confirm that it is you
          </a>{" "}
          in a new tab, then press Set new password again.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="submit" variant="primary" loading={progress !== null}>
          {progress === null
            ? "Set new password"
            : `Making keys ${Math.round(progress * 100)}%`}
        </Button>
        <button
          type="button"
          onClick={onCancel}
          className="text-fg-muted hover:text-fg cursor-pointer text-sm"
        >
          Back to unlock
        </button>
      </div>
    </form>
  );
}
