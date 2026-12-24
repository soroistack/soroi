import type { StoredAccount } from "~/features/keys/account-client";
import { useState } from "react";
import { Button, TextField } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { unlockAccount, upgradeToKem } from "~/features/keys/account-client";
import { MasterPasswordField } from "~/features/keys/components/MasterPasswordField";
import { TrustDeviceField } from "~/features/keys/components/TrustDeviceField";
import {
  forgetSecretKey,
  rememberSecretKey,
  storedSecretKey,
} from "~/features/keys/device-secret-key";
import { setUnlocked } from "~/features/keys/keys-store";
import { useTRPC } from "~/platform/trpc-client";

export function UnlockForm({
  account,
  onForgot,
}: {
  account: StoredAccount;
  onForgot: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [remembered, setRemembered] = useState(() =>
    storedSecretKey(account.accountId),
  );
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  async function submit(form: FormData) {
    setError(null);
    setProgress(0);
    const secretKeyText = remembered ?? String(form.get("secretKey"));
    try {
      const keys = await unlockAccount({
        account,
        masterPassword: String(form.get("password")),
        secretKeyText,
        onProgress: setProgress,
      });
      if (!remembered && form.get("trust")) {
        rememberSecretKey(account.accountId, secretKeyText);
      }
      setUnlocked({ accountId: account.accountId, keys });
      // Runs on the side. After a failure the next unlock tries again.
      upgradeToKem(account.accountId, keys, () =>
        queryClient.fetchQuery(trpc.e2e.sync.pull.queryOptions({})),
      ).catch(() => undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unlock failed.");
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
          Unlock your vault
        </h2>
        <p className="text-fg-muted text-sm">
          Your secrets open on this device. The server only stores them
          encrypted.
        </p>
      </div>
      <MasterPasswordField name="password" autoFocus />
      {remembered ? (
        <p className="text-fg-muted text-sm">
          This browser keeps your secret key.{" "}
          <button
            type="button"
            className="text-fg cursor-pointer underline underline-offset-2"
            onClick={() => {
              forgetSecretKey(account.accountId);
              setRemembered(null);
            }}
          >
            Forget it
          </button>
        </p>
      ) : (
        <>
          <TextField
            label="Secret key"
            name="secretKey"
            required
            placeholder="A1-XXXXXX-XXXXXX-XXXXXX-XXXXXX-XX"
            autoComplete="off"
            spellCheck={false}
            className="font-mono"
          />
          <TrustDeviceField defaultChecked={false} />
        </>
      )}
      {error ? <p className="text-danger text-sm">{error}</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="submit" variant="primary" loading={progress !== null}>
          {progress === null
            ? "Unlock"
            : `Unlocking ${Math.round(progress * 100)}%`}
        </Button>
        <button
          type="button"
          onClick={onForgot}
          className="text-fg-muted hover:text-fg cursor-pointer text-sm"
        >
          Forgot your master password?
        </button>
      </div>
    </form>
  );
}
